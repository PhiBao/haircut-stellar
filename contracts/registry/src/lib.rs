#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, token, Address, BytesN, Env,
};

pub const STATUS_ACTIVE: u32 = 0;
pub const STATUS_DISPUTED: u32 = 1;
pub const STATUS_SLASHED: u32 = 2;
pub const STATUS_WITHDRAWN: u32 = 3;

pub const DISPUTE_OPEN: u32 = 0;
pub const DISPUTE_UPHELD: u32 = 1;
pub const DISPUTE_REJECTED: u32 = 2;

pub const CONFIDENCE_LOW: u32 = 0;
pub const CONFIDENCE_MEDIUM: u32 = 1;
pub const CONFIDENCE_HIGH: u32 = 2;

const DAY: u64 = 86_400;
const INSTANCE_THRESHOLD: u32 = DAY as u32;
const INSTANCE_EXTEND: u32 = 30 * DAY as u32;
const ENTRY_THRESHOLD: u32 = 30 * DAY as u32;
const ENTRY_EXTEND: u32 = 120 * DAY as u32;
const MAX_LTV_BPS: u32 = 9500;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    Config,
    NextId,
    NextDisputeId,
    Attestation(u64),
    Latest(Address),
    Dispute(u64),
    DisputeByAttestation(u64),
    Reputation(Address),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Dispute {
    pub id: u64,
    pub attestation_id: u64,
    pub disputer: Address,
    pub bond: i128,
    pub evidence_hash: BytesN<32>,
    pub opened_at: u64,
    pub status: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub admin: Address,
    pub resolver: Address,
    pub treasury: Address,
    pub stake_token: Address,
    pub min_stake: i128,
    pub challenge_window: u64,
    pub max_freshness: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Attestation {
    pub id: u64,
    pub underwriter: Address,
    pub asset: Address,
    pub payload_hash: BytesN<32>,
    pub nav: i128,
    pub liquidation_value: i128,
    pub max_ltv_bps: u32,
    pub confidence: u32,
    pub issued_at: u64,
    pub expires_at: u64,
    pub stake: i128,
    pub status: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LendingParams {
    pub liquidation_value: i128,
    pub max_ltv_bps: u32,
    pub expires_at: u64,
    pub status: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Reputation {
    pub attestations: u32,
    pub disputes: u32,
    pub losses: u32,
    pub stake_locked: i128,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    InvalidAmount = 3,
    InvalidLtv = 4,
    InvalidExpiry = 5,
    StakeTooLow = 6,
    NotFound = 7,
    Stale = 8,
    NotActive = 9,
    Unauthorized = 10,
    InvalidStatus = 11,
    AlreadyDisputed = 12,
    ChallengeClosed = 13,
    InsufficientStake = 14,
    MathOverflow = 15,
    NotExpired = 16,
}

#[contract]
pub struct Registry;

#[contractimpl]
impl Registry {
    pub fn init(
        env: Env,
        admin: Address,
        resolver: Address,
        treasury: Address,
        stake_token: Address,
        min_stake: i128,
        challenge_window: u64,
        max_freshness: u64,
    ) -> Result<(), Error> {
        if env.storage().instance().has(&DataKey::Config) {
            return Err(Error::AlreadyInitialized);
        }
        admin.require_auth();
        if min_stake <= 0 {
            return Err(Error::InvalidAmount);
        }
        if challenge_window == 0 || max_freshness == 0 {
            return Err(Error::InvalidExpiry);
        }
        let config = Config {
            admin,
            resolver,
            treasury,
            stake_token,
            min_stake,
            challenge_window,
            max_freshness,
        };
        env.storage().instance().set(&DataKey::Config, &config);
        env.storage().instance().set(&DataKey::NextId, &1u64);
        env.storage().instance().set(&DataKey::NextDisputeId, &1u64);
        bump_instance(&env);
        Ok(())
    }

    pub fn config(env: Env) -> Result<Config, Error> {
        load_config(&env)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn attest(
        env: Env,
        underwriter: Address,
        asset: Address,
        payload_hash: BytesN<32>,
        nav: i128,
        liquidation_value: i128,
        max_ltv_bps: u32,
        confidence: u32,
        expires_at: u64,
        stake: i128,
    ) -> Result<u64, Error> {
        underwriter.require_auth();
        let config = load_config(&env)?;
        let now = env.ledger().timestamp();

        if stake < config.min_stake {
            return Err(Error::StakeTooLow);
        }
        if nav <= 0 || liquidation_value <= 0 || liquidation_value > nav {
            return Err(Error::InvalidAmount);
        }
        if max_ltv_bps > MAX_LTV_BPS {
            return Err(Error::InvalidLtv);
        }
        if confidence > CONFIDENCE_HIGH {
            return Err(Error::InvalidAmount);
        }
        if expires_at <= now {
            return Err(Error::InvalidExpiry);
        }

        let token_client = token::Client::new(&env, &config.stake_token);
        token_client.transfer(&underwriter, &env.current_contract_address(), &stake);

        let id: u64 = env
            .storage()
            .instance()
            .get(&DataKey::NextId)
            .unwrap_or(1);
        let next = id.checked_add(1).ok_or(Error::MathOverflow)?;
        env.storage().instance().set(&DataKey::NextId, &next);

        let attestation = Attestation {
            id,
            underwriter: underwriter.clone(),
            asset: asset.clone(),
            payload_hash,
            nav,
            liquidation_value,
            max_ltv_bps,
            confidence,
            issued_at: now,
            expires_at,
            stake,
            status: STATUS_ACTIVE,
        };
        let key = DataKey::Attestation(id);
        env.storage().persistent().set(&key, &attestation);
        bump_entry(&env, &key);

        let latest_key = DataKey::Latest(asset.clone());
        env.storage().persistent().set(&latest_key, &id);
        bump_entry(&env, &latest_key);

        let mut rep = load_reputation(&env, &underwriter);
        rep.attestations = rep.attestations.checked_add(1).ok_or(Error::MathOverflow)?;
        rep.stake_locked = rep
            .stake_locked
            .checked_add(stake)
            .ok_or(Error::MathOverflow)?;
        save_reputation(&env, &underwriter, &rep);

        env.events().publish(
            (symbol_short!("attested"), underwriter, asset),
            (id, nav, liquidation_value, max_ltv_bps, expires_at),
        );
        bump_instance(&env);
        Ok(id)
    }

    pub fn get(env: Env, id: u64) -> Result<Attestation, Error> {
        load_attestation(&env, id)
    }

    pub fn latest(env: Env, asset: Address) -> Result<Option<Attestation>, Error> {
        let key = DataKey::Latest(asset);
        let id: Option<u64> = env.storage().persistent().get(&key);
        match id {
            Some(id) => Ok(Some(load_attestation(&env, id)?)),
            None => Ok(None),
        }
    }

    pub fn reputation(env: Env, underwriter: Address) -> Reputation {
        load_reputation(&env, &underwriter)
    }

    pub fn get_lending_params(env: Env, asset: Address) -> Result<LendingParams, Error> {
        let config = load_config(&env)?;
        let key = DataKey::Latest(asset);
        let id: u64 = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(Error::NotFound)?;
        let att = load_attestation(&env, id)?;
        let now = env.ledger().timestamp();
        if att.status != STATUS_ACTIVE {
            return Err(Error::NotActive);
        }
        if now > att.expires_at {
            return Err(Error::Stale);
        }
        let max_age = att
            .issued_at
            .checked_add(config.max_freshness)
            .ok_or(Error::MathOverflow)?;
        if now > max_age {
            return Err(Error::Stale);
        }
        Ok(LendingParams {
            liquidation_value: att.liquidation_value,
            max_ltv_bps: att.max_ltv_bps,
            expires_at: att.expires_at,
            status: att.status,
        })
    }

    pub fn dispute(
        env: Env,
        disputer: Address,
        attestation_id: u64,
        bond: i128,
        evidence_hash: BytesN<32>,
    ) -> Result<u64, Error> {
        disputer.require_auth();
        let config = load_config(&env)?;
        let mut att = load_attestation(&env, attestation_id)?;
        let now = env.ledger().timestamp();

        if att.status == STATUS_DISPUTED {
            return Err(Error::AlreadyDisputed);
        }
        if att.status != STATUS_ACTIVE {
            return Err(Error::NotActive);
        }
        if now > att.expires_at {
            return Err(Error::ChallengeClosed);
        }
        if bond < config.min_stake {
            return Err(Error::StakeTooLow);
        }

        let dispute_key = DataKey::DisputeByAttestation(attestation_id);
        if env.storage().persistent().has(&dispute_key) {
            return Err(Error::AlreadyDisputed);
        }

        token::Client::new(&env, &config.stake_token).transfer(
            &disputer,
            &env.current_contract_address(),
            &bond,
        );

        let id: u64 = env
            .storage()
            .instance()
            .get(&DataKey::NextDisputeId)
            .unwrap_or(1);
        let next = id.checked_add(1).ok_or(Error::MathOverflow)?;
        env.storage().instance().set(&DataKey::NextDisputeId, &next);

        let dispute = Dispute {
            id,
            attestation_id,
            disputer: disputer.clone(),
            bond,
            evidence_hash,
            opened_at: now,
            status: DISPUTE_OPEN,
        };
        let key = DataKey::Dispute(id);
        env.storage().persistent().set(&key, &dispute);
        bump_entry(&env, &key);

        env.storage().persistent().set(&dispute_key, &id);
        bump_entry(&env, &dispute_key);

        att.status = STATUS_DISPUTED;
        let att_key = DataKey::Attestation(attestation_id);
        env.storage().persistent().set(&att_key, &att);
        bump_entry(&env, &att_key);

        let mut rep = load_reputation(&env, &att.underwriter);
        rep.disputes = rep.disputes.checked_add(1).ok_or(Error::MathOverflow)?;
        save_reputation(&env, &att.underwriter, &rep);

        env.events().publish(
            (symbol_short!("disputed"), disputer, att.asset),
            (attestation_id, id, bond),
        );
        bump_instance(&env);
        Ok(id)
    }

    pub fn resolve(env: Env, attestation_id: u64, uphold: bool) -> Result<(), Error> {
        let config = load_config(&env)?;
        config.resolver.require_auth();

        let mut att = load_attestation(&env, attestation_id)?;
        if att.status != STATUS_DISPUTED {
            return Err(Error::InvalidStatus);
        }
        let dispute_id: u64 = env
            .storage()
            .persistent()
            .get(&DataKey::DisputeByAttestation(attestation_id))
            .ok_or(Error::NotFound)?;
        let mut dispute = load_dispute(&env, dispute_id)?;
        if dispute.status != DISPUTE_OPEN {
            return Err(Error::InvalidStatus);
        }

        let token_client = token::Client::new(&env, &config.stake_token);
        let contract = env.current_contract_address();

        if uphold {
            let half = dispute.bond / 2;
            let rest = dispute
                .bond
                .checked_sub(half)
                .ok_or(Error::MathOverflow)?;
            token_client.transfer(&contract, &att.underwriter, &half);
            token_client.transfer(&contract, &config.treasury, &rest);
            att.status = STATUS_ACTIVE;
            dispute.status = DISPUTE_REJECTED;
        } else {
            let half = att.stake / 2;
            let rest = att.stake.checked_sub(half).ok_or(Error::MathOverflow)?;
            let to_disputer = dispute
                .bond
                .checked_add(half)
                .ok_or(Error::MathOverflow)?;
            token_client.transfer(&contract, &dispute.disputer, &to_disputer);
            token_client.transfer(&contract, &config.treasury, &rest);
            att.status = STATUS_SLASHED;
            dispute.status = DISPUTE_UPHELD;

            let mut rep = load_reputation(&env, &att.underwriter);
            rep.losses = rep.losses.checked_add(1).ok_or(Error::MathOverflow)?;
            rep.stake_locked = rep.stake_locked.saturating_sub(att.stake);
            save_reputation(&env, &att.underwriter, &rep);
            att.stake = 0;
        }

        let att_key = DataKey::Attestation(attestation_id);
        env.storage().persistent().set(&att_key, &att);
        bump_entry(&env, &att_key);
        let dispute_key = DataKey::Dispute(dispute_id);
        env.storage().persistent().set(&dispute_key, &dispute);
        bump_entry(&env, &dispute_key);

        env.events().publish(
            (symbol_short!("resolved"), att.underwriter, att.asset),
            (attestation_id, dispute_id, uphold, att.status),
        );
        bump_instance(&env);
        Ok(())
    }

    pub fn withdraw(env: Env, attestation_id: u64) -> Result<(), Error> {
        let mut att = load_attestation(&env, attestation_id)?;
        att.underwriter.require_auth();
        if att.status != STATUS_ACTIVE {
            return Err(Error::NotActive);
        }
        let now = env.ledger().timestamp();
        if now <= att.expires_at {
            return Err(Error::NotExpired);
        }
        if att.stake <= 0 {
            return Err(Error::InvalidAmount);
        }
        let stake = att.stake;
        att.stake = 0;
        att.status = STATUS_WITHDRAWN;

        let config = load_config(&env)?;
        token::Client::new(&env, &config.stake_token).transfer(
            &env.current_contract_address(),
            &att.underwriter,
            &stake,
        );

        let key = DataKey::Attestation(attestation_id);
        env.storage().persistent().set(&key, &att);
        bump_entry(&env, &key);

        let mut rep = load_reputation(&env, &att.underwriter);
        rep.stake_locked = rep.stake_locked.saturating_sub(stake);
        save_reputation(&env, &att.underwriter, &rep);

        env.events().publish(
            (symbol_short!("withdrawn"), att.underwriter, att.asset),
            (attestation_id, stake),
        );
        bump_instance(&env);
        Ok(())
    }

    pub fn set_resolver(env: Env, resolver: Address) -> Result<(), Error> {
        let config = load_config(&env)?;
        config.admin.require_auth();
        let mut config = config;
        config.resolver = resolver;
        env.storage().instance().set(&DataKey::Config, &config);
        bump_instance(&env);
        Ok(())
    }

    pub fn set_min_stake(env: Env, min_stake: i128) -> Result<(), Error> {
        let config = load_config(&env)?;
        config.admin.require_auth();
        if min_stake <= 0 {
            return Err(Error::InvalidAmount);
        }
        let mut config = config;
        config.min_stake = min_stake;
        env.storage().instance().set(&DataKey::Config, &config);
        bump_instance(&env);
        Ok(())
    }

    pub fn set_windows(
        env: Env,
        challenge_window: u64,
        max_freshness: u64,
    ) -> Result<(), Error> {
        let config = load_config(&env)?;
        config.admin.require_auth();
        if challenge_window == 0 || max_freshness == 0 {
            return Err(Error::InvalidExpiry);
        }
        let mut config = config;
        config.challenge_window = challenge_window;
        config.max_freshness = max_freshness;
        env.storage().instance().set(&DataKey::Config, &config);
        bump_instance(&env);
        Ok(())
    }
}

fn load_dispute(env: &Env, id: u64) -> Result<Dispute, Error> {
    let key = DataKey::Dispute(id);
    env.storage()
        .persistent()
        .get(&key)
        .ok_or(Error::NotFound)
}

fn load_attestation(env: &Env, id: u64) -> Result<Attestation, Error> {
    let key = DataKey::Attestation(id);
    env.storage()
        .persistent()
        .get(&key)
        .ok_or(Error::NotFound)
}

fn load_reputation(env: &Env, underwriter: &Address) -> Reputation {
    env.storage()
        .persistent()
        .get(&DataKey::Reputation(underwriter.clone()))
        .unwrap_or(Reputation {
            attestations: 0,
            disputes: 0,
            losses: 0,
            stake_locked: 0,
        })
}

fn save_reputation(env: &Env, underwriter: &Address, rep: &Reputation) {
    let key = DataKey::Reputation(underwriter.clone());
    env.storage().persistent().set(&key, rep);
    bump_entry(env, &key);
}

fn bump_entry(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, ENTRY_THRESHOLD, ENTRY_EXTEND);
}

fn load_config(env: &Env) -> Result<Config, Error> {
    env.storage()
        .instance()
        .get(&DataKey::Config)
        .ok_or(Error::NotInitialized)
}

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_THRESHOLD, INSTANCE_EXTEND);
}

#[cfg(test)]
mod test;
