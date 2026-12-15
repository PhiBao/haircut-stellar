use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token, Address, BytesN, Env,
};

fn setup(env: &Env) -> (RegistryClient<'_>, Address, Address, Address, Address) {
    env.mock_all_auths();
    let admin = Address::generate(env);
    let resolver = Address::generate(env);
    let treasury = Address::generate(env);
    let token = Address::generate(env);
    let id = env.register(Registry, ());
    let client = RegistryClient::new(env, &id);
    (client, admin, resolver, treasury, token)
}

#[test]
fn init_stores_config() {
    let env = Env::default();
    let (client, admin, resolver, treasury, token) = setup(&env);

    client.init(&admin, &resolver, &treasury, &token, &100_0000000, &3600, &86400);

    let cfg = client.config();
    assert_eq!(cfg.admin, admin);
    assert_eq!(cfg.resolver, resolver);
    assert_eq!(cfg.treasury, treasury);
    assert_eq!(cfg.stake_token, token);
    assert_eq!(cfg.min_stake, 100_0000000);
    assert_eq!(cfg.challenge_window, 3600);
    assert_eq!(cfg.max_freshness, 86400);
}

#[test]
fn init_twice_fails() {
    let env = Env::default();
    let (client, admin, resolver, treasury, token) = setup(&env);

    client.init(&admin, &resolver, &treasury, &token, &100_0000000, &3600, &86400);
    let res = client.try_init(&admin, &resolver, &treasury, &token, &100_0000000, &3600, &86400);
    assert_eq!(res, Err(Ok(Error::AlreadyInitialized)));
}

#[test]
fn init_rejects_zero_stake() {
    let env = Env::default();
    let (client, admin, resolver, treasury, token) = setup(&env);
    let res = client.try_init(&admin, &resolver, &treasury, &token, &0, &3600, &86400);
    assert_eq!(res, Err(Ok(Error::InvalidAmount)));
}

#[test]
fn init_rejects_zero_windows() {
    let env = Env::default();
    let (client, admin, resolver, treasury, token) = setup(&env);
    let res = client.try_init(&admin, &resolver, &treasury, &token, &100_0000000, &0, &86400);
    assert_eq!(res, Err(Ok(Error::InvalidExpiry)));
}

#[test]
fn config_before_init_fails() {
    let env = Env::default();
    let id = env.register(Registry, ());
    let client = RegistryClient::new(&env, &id);
    let res = client.try_config();
    assert_eq!(res, Err(Ok(Error::NotInitialized)));
}

// ---------- T06: attest + read ----------

struct Fixture<'a> {
    env: Env,
    client: RegistryClient<'a>,
    token_id: Address,
    admin: Address,
    resolver: Address,
    treasury: Address,
    underwriter: Address,
    disputer: Address,
    asset: Address,
}

fn fixture<'a>() -> Fixture<'a> {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let token_id = sac.address();
    let underwriter = Address::generate(&env);
    let disputer = Address::generate(&env);
    let asset = Address::generate(&env);
    let resolver = Address::generate(&env);
    let treasury = Address::generate(&env);

    let id = env.register(Registry, ());
    let client = RegistryClient::new(&env, &id);
    client.init(
        &admin,
        &resolver,
        &treasury,
        &token_id,
        &100_0000000,
        &3600,
        &86_400,
    );
    let token_admin = token::StellarAssetClient::new(&env, &token_id);
    token_admin.mint(&underwriter, &10_000_0000000);
    token_admin.mint(&disputer, &10_000_0000000);
    Fixture {
        env,
        client,
        token_id,
        admin,
        resolver,
        treasury,
        underwriter,
        disputer,
        asset,
    }
}

fn open_attestation(f: &Fixture, stake: i128, expires_in: u64) -> u64 {
    let now = f.env.ledger().timestamp();
    f.client.attest(
        &f.underwriter,
        &f.asset,
        &hash(&f.env, 9),
        &1_0000000,
        &820_0000,
        &5500,
        &CONFIDENCE_MEDIUM,
        &(now + expires_in),
        &stake,
    )
}

fn hash(env: &Env, byte: u8) -> BytesN<32> {
    BytesN::from_array(env, &[byte; 32])
}

#[test]
fn attest_stores_and_moves_stake() {
    let f = fixture();
    let id = f.client.attest(
        &f.underwriter,
        &f.asset,
        &hash(&f.env, 7),
        &1_0000000,
        &820_0000,
        &5500,
        &CONFIDENCE_MEDIUM,
        &(f.env.ledger().timestamp() + 86_400),
        &500_0000000,
    );
    assert_eq!(id, 1);

    let att = f.client.get(&1);
    assert_eq!(att.underwriter, f.underwriter);
    assert_eq!(att.asset, f.asset);
    assert_eq!(att.nav, 1_0000000);
    assert_eq!(att.liquidation_value, 820_0000);
    assert_eq!(att.max_ltv_bps, 5500);
    assert_eq!(att.status, STATUS_ACTIVE);

    let balance = token::Client::new(&f.env, &f.token_id).balance(&f.client.address);
    assert_eq!(balance, 500_0000000);

    let latest = f.client.latest(&f.asset).unwrap();
    assert_eq!(latest.id, 1);

    let params = f.client.get_lending_params(&f.asset);
    assert_eq!(params.liquidation_value, 820_0000);
    assert_eq!(params.max_ltv_bps, 5500);

    let rep = f.client.reputation(&f.underwriter);
    assert_eq!(rep.attestations, 1);
    assert_eq!(rep.stake_locked, 500_0000000);
}

#[test]
fn attest_below_min_stake_fails() {
    let f = fixture();
    let res = f.client.try_attest(
        &f.underwriter,
        &f.asset,
        &hash(&f.env, 1),
        &1_0000000,
        &900_0000,
        &5000,
        &CONFIDENCE_MEDIUM,
        &(f.env.ledger().timestamp() + 86_400),
        &50_0000000,
    );
    assert_eq!(res, Err(Ok(Error::StakeTooLow)));
}

#[test]
fn attest_rejects_liquidation_above_nav() {
    let f = fixture();
    let res = f.client.try_attest(
        &f.underwriter,
        &f.asset,
        &hash(&f.env, 2),
        &1_0000000,
        &1_1000000,
        &5000,
        &CONFIDENCE_MEDIUM,
        &(f.env.ledger().timestamp() + 86_400),
        &500_0000000,
    );
    assert_eq!(res, Err(Ok(Error::InvalidAmount)));
}

#[test]
fn attest_rejects_ltv_above_cap() {
    let f = fixture();
    let res = f.client.try_attest(
        &f.underwriter,
        &f.asset,
        &hash(&f.env, 3),
        &1_0000000,
        &900_0000,
        &9600,
        &CONFIDENCE_MEDIUM,
        &(f.env.ledger().timestamp() + 86_400),
        &500_0000000,
    );
    assert_eq!(res, Err(Ok(Error::InvalidLtv)));
}

#[test]
fn attest_rejects_expired() {
    let f = fixture();
    let now = f.env.ledger().timestamp();
    let res = f.client.try_attest(
        &f.underwriter,
        &f.asset,
        &hash(&f.env, 4),
        &1_0000000,
        &900_0000,
        &5000,
        &CONFIDENCE_MEDIUM,
        &now,
        &500_0000000,
    );
    assert_eq!(res, Err(Ok(Error::InvalidExpiry)));
}

#[test]
fn lending_params_go_stale_after_max_freshness() {
    let f = fixture();
    let now = f.env.ledger().timestamp();
    f.client.attest(
        &f.underwriter,
        &f.asset,
        &hash(&f.env, 5),
        &1_0000000,
        &900_0000,
        &5000,
        &CONFIDENCE_MEDIUM,
        &(now + 200_000),
        &500_0000000,
    );
    f.env.ledger().set_timestamp(now + 86_401);
    let res = f.client.try_get_lending_params(&f.asset);
    assert_eq!(res, Err(Ok(Error::Stale)));
}

#[test]
fn latest_returns_none_for_unknown_asset() {
    let f = fixture();
    let other = Address::generate(&f.env);
    assert!(f.client.latest(&other).is_none());
    let res = f.client.try_get_lending_params(&other);
    assert_eq!(res, Err(Ok(Error::NotFound)));
}

#[test]
fn config_reports_stake_token() {
    let f = fixture();
    assert_eq!(f.client.config().stake_token, f.token_id);
    assert_eq!(f.client.config().admin, f.admin);
}

// ---------- T07: dispute, resolve, slash, withdraw ----------

#[test]
fn dispute_opens_and_moves_bond() {
    let f = fixture();
    let id = open_attestation(&f, 500_0000000, 86_400);
    let dispute_id = f.client.dispute(
        &f.disputer,
        &id,
        &200_0000000,
        &hash(&f.env, 3),
    );
    assert_eq!(dispute_id, 1);
    assert_eq!(f.client.get(&id).status, STATUS_DISPUTED);
    let token = token::Client::new(&f.env, &f.token_id);
    assert_eq!(token.balance(&f.client.address), 700_0000000);
    assert_eq!(f.client.reputation(&f.underwriter).disputes, 1);
    let res = f.client.try_get_lending_params(&f.asset);
    assert_eq!(res, Err(Ok(Error::NotActive)));
}

#[test]
fn dispute_after_expiry_fails() {
    let f = fixture();
    let id = open_attestation(&f, 500_0000000, 100);
    f.env.ledger().set_timestamp(f.env.ledger().timestamp() + 101);
    let res = f.client.try_dispute(&f.disputer, &id, &200_0000000, &hash(&f.env, 3));
    assert_eq!(res, Err(Ok(Error::ChallengeClosed)));
}

#[test]
fn double_dispute_fails() {
    let f = fixture();
    let id = open_attestation(&f, 500_0000000, 86_400);
    f.client.dispute(&f.disputer, &id, &200_0000000, &hash(&f.env, 3));
    let res = f.client.try_dispute(&f.disputer, &id, &200_0000000, &hash(&f.env, 4));
    assert_eq!(res, Err(Ok(Error::AlreadyDisputed)));
}

#[test]
fn resolve_uphold_returns_attestation_and_splits_bond() {
    let f = fixture();
    let id = open_attestation(&f, 500_0000000, 86_400);
    f.client.dispute(&f.disputer, &id, &200_0000000, &hash(&f.env, 3));
    f.client.resolve(&id, &true);

    assert_eq!(f.client.get(&id).status, STATUS_ACTIVE);
    let token = token::Client::new(&f.env, &f.token_id);
    // underwriter: 10,000 - 500 stake + 100 (half of the 200 bond)
    assert_eq!(token.balance(&f.underwriter), 9_600_0000000);
    assert_eq!(token.balance(&f.treasury), 100_0000000);
    assert_eq!(token.balance(&f.client.address), 500_0000000);
    assert_eq!(f.client.get_lending_params(&f.asset).max_ltv_bps, 5500);
}

#[test]
fn resolve_slash_returns_bond_and_splits_stake() {
    let f = fixture();
    let id = open_attestation(&f, 500_0000000, 86_400);
    f.client.dispute(&f.disputer, &id, &200_0000000, &hash(&f.env, 3));
    f.client.resolve(&id, &false);

    let att = f.client.get(&id);
    assert_eq!(att.status, STATUS_SLASHED);
    assert_eq!(att.stake, 0);
    let token = token::Client::new(&f.env, &f.token_id);
    // disputer: 10,000 - 200 bond + 200 bond back + 250 (half of the 500 stake)
    assert_eq!(token.balance(&f.disputer), 10_250_0000000);
    assert_eq!(token.balance(&f.treasury), 250_0000000);
    assert_eq!(token.balance(&f.client.address), 0);
    let rep = f.client.reputation(&f.underwriter);
    assert_eq!(rep.losses, 1);
    assert_eq!(rep.stake_locked, 0);
    let res = f.client.try_get_lending_params(&f.asset);
    assert_eq!(res, Err(Ok(Error::NotActive)));
}

#[test]
fn double_resolve_fails() {
    let f = fixture();
    let id = open_attestation(&f, 500_0000000, 86_400);
    f.client.dispute(&f.disputer, &id, &200_0000000, &hash(&f.env, 3));
    f.client.resolve(&id, &false);
    let res = f.client.try_resolve(&id, &false);
    assert_eq!(res, Err(Ok(Error::InvalidStatus)));
}

#[test]
fn withdraw_before_expiry_fails() {
    let f = fixture();
    let id = open_attestation(&f, 500_0000000, 86_400);
    let res = f.client.try_withdraw(&id);
    assert_eq!(res, Err(Ok(Error::NotExpired)));
}

#[test]
fn withdraw_after_expiry_returns_stake_once() {
    let f = fixture();
    let id = open_attestation(&f, 500_0000000, 100);
    f.env.ledger().set_timestamp(f.env.ledger().timestamp() + 101);
    f.client.withdraw(&id);
    let token = token::Client::new(&f.env, &f.token_id);
    assert_eq!(token.balance(&f.underwriter), 10_000_0000000);
    assert_eq!(token.balance(&f.client.address), 0);
    assert_eq!(f.client.get(&id).status, STATUS_WITHDRAWN);
    let res = f.client.try_withdraw(&id);
    assert_eq!(res, Err(Ok(Error::NotActive)));
}

#[test]
fn admin_can_update_windows() {
    let f = fixture();
    f.client.set_windows(&7200, &172_800);
    let cfg = f.client.config();
    assert_eq!(cfg.challenge_window, 7200);
    assert_eq!(cfg.max_freshness, 172_800);
    f.client.set_min_stake(&50_0000000);
    assert_eq!(f.client.config().min_stake, 50_0000000);
}
