#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, token, vec, Address, Env, IntoVal, Symbol,
};

const SCALE: i128 = 10_000_000; // 7 decimals
const BPS: i128 = 10_000;

const STATUS_ACTIVE: u32 = 0;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    Config,
    Position(Address),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub admin: Address,
    pub usdc: Address,
    pub registry: Address,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PositionState {
    pub asset: Address,
    pub collateral: i128,
    pub debt: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Position {
    pub asset: Address,
    pub collateral: i128,
    pub debt: i128,
    pub max_borrow: i128,
}

// Mirrors the registry's LendingParams so the pool can decode the cross-contract result.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LendingParams {
    pub liquidation_value: i128,
    pub max_ltv_bps: u32,
    pub expires_at: u64,
    pub status: u32,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    InvalidAmount = 3,
    NoPosition = 4,
    WrongAsset = 5,
    NoAttestation = 6,
    OverLtv = 7,
    InsufficientCollateral = 8,
    MathOverflow = 9,
    Unauthorized = 10,
    InsufficientLiquidity = 11,
}

#[contract]
pub struct DemoPool;

#[contractimpl]
impl DemoPool {
    pub fn init(env: Env, admin: Address, usdc: Address, registry: Address) -> Result<(), Error> {
        if env.storage().instance().has(&DataKey::Config) {
            return Err(Error::AlreadyInitialized);
        }
        admin.require_auth();
        env.storage().instance().set(
            &DataKey::Config,
            &Config {
                admin,
                usdc,
                registry,
            },
        );
        bump_instance(&env);
        Ok(())
    }

    pub fn config(env: Env) -> Result<Config, Error> {
        load_config(&env)
    }

    pub fn fund(env: Env, amount: i128) -> Result<(), Error> {
        let config = load_config(&env)?;
        config.admin.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        token::Client::new(&env, &config.usdc).transfer(
            &config.admin,
            &env.current_contract_address(),
            &amount,
        );
        env.events().publish((symbol_short!("funded"),), amount);
        bump_instance(&env);
        Ok(())
    }

    pub fn deposit_collateral(
        env: Env,
        user: Address,
        asset: Address,
        amount: i128,
    ) -> Result<(), Error> {
        user.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let config = load_config(&env)?;
        let mut pos = load_position(&env, &user);
        if pos.collateral > 0 && pos.asset != asset {
            return Err(Error::WrongAsset);
        }
        token::Client::new(&env, &asset).transfer(
            &user,
            &env.current_contract_address(),
            &amount,
        );
        pos.asset = asset;
        pos.collateral = pos
            .collateral
            .checked_add(amount)
            .ok_or(Error::MathOverflow)?;
        save_position(&env, &user, &pos);
        env.events().publish((symbol_short!("collat"), user), amount);
        let _ = config;
        Ok(())
    }

    pub fn borrow(env: Env, user: Address, amount: i128) -> Result<(), Error> {
        user.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let config = load_config(&env)?;
        let mut pos = load_position(&env, &user);
        if pos.collateral <= 0 {
            return Err(Error::NoPosition);
        }
        let params = load_params(&env, &config.registry, &pos.asset)?;
        let max_debt = max_debt_for(pos.collateral, &params)?;
        let new_debt = pos.debt.checked_add(amount).ok_or(Error::MathOverflow)?;
        if new_debt > max_debt {
            return Err(Error::OverLtv);
        }
        let pool_balance = token::Client::new(&env, &config.usdc)
            .balance(&env.current_contract_address());
        if pool_balance < amount {
            return Err(Error::InsufficientLiquidity);
        }
        token::Client::new(&env, &config.usdc).transfer(
            &env.current_contract_address(),
            &user,
            &amount,
        );
        pos.debt = new_debt;
        save_position(&env, &user, &pos);
        env.events().publish((symbol_short!("borrowed"), user), amount);
        Ok(())
    }

    pub fn repay(env: Env, user: Address, amount: i128) -> Result<(), Error> {
        user.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let config = load_config(&env)?;
        let mut pos = load_position(&env, &user);
        if pos.debt <= 0 {
            return Err(Error::NoPosition);
        }
        let repay = if amount > pos.debt { pos.debt } else { amount };
        token::Client::new(&env, &config.usdc).transfer(
            &user,
            &env.current_contract_address(),
            &repay,
        );
        pos.debt = pos.debt.checked_sub(repay).ok_or(Error::MathOverflow)?;
        save_position(&env, &user, &pos);
        env.events().publish((symbol_short!("repaid"), user), repay);
        Ok(())
    }

    pub fn withdraw_collateral(env: Env, user: Address, amount: i128) -> Result<(), Error> {
        user.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let config = load_config(&env)?;
        let mut pos = load_position(&env, &user);
        if amount > pos.collateral {
            return Err(Error::InsufficientCollateral);
        }
        let remaining = pos
            .collateral
            .checked_sub(amount)
            .ok_or(Error::MathOverflow)?;
        if pos.debt > 0 {
            let params = load_params(&env, &config.registry, &pos.asset)?;
            let max_debt = max_debt_for(remaining, &params)?;
            if pos.debt > max_debt {
                return Err(Error::OverLtv);
            }
        }
        token::Client::new(&env, &pos.asset).transfer(
            &env.current_contract_address(),
            &user,
            &amount,
        );
        pos.collateral = remaining;
        save_position(&env, &user, &pos);
        env.events().publish((symbol_short!("withdrew"), user), amount);
        Ok(())
    }

    pub fn position(env: Env, user: Address) -> Result<Position, Error> {
        let config = load_config(&env)?;
        let pos = load_position(&env, &user);
        let max_borrow = if pos.collateral > 0 {
            match load_params(&env, &config.registry, &pos.asset) {
                Ok(params) => max_debt_for(pos.collateral, &params).unwrap_or(0),
                Err(_) => 0,
            }
        } else {
            0
        };
        Ok(Position {
            asset: pos.asset,
            collateral: pos.collateral,
            debt: pos.debt,
            max_borrow,
        })
    }
}

fn max_debt_for(collateral: i128, params: &LendingParams) -> Result<i128, Error> {
    if params.status != STATUS_ACTIVE {
        return Err(Error::NoAttestation);
    }
    let value = collateral
        .checked_mul(params.liquidation_value)
        .ok_or(Error::MathOverflow)?
        .checked_div(SCALE)
        .ok_or(Error::MathOverflow)?;
    value
        .checked_mul(params.max_ltv_bps as i128)
        .ok_or(Error::MathOverflow)?
        .checked_div(BPS)
        .ok_or(Error::MathOverflow)
}

fn load_params(env: &Env, registry: &Address, asset: &Address) -> Result<LendingParams, Error> {
    let args = vec![env, asset.into_val(env)];
    match env.try_invoke_contract::<LendingParams, soroban_sdk::Error>(
        registry,
        &Symbol::new(env, "get_lending_params"),
        args,
    ) {
        Ok(Ok(params)) => Ok(params),
        _ => Err(Error::NoAttestation),
    }
}

fn load_config(env: &Env) -> Result<Config, Error> {
    env.storage()
        .instance()
        .get(&DataKey::Config)
        .ok_or(Error::NotInitialized)
}

fn load_position(env: &Env, user: &Address) -> PositionState {
    env.storage()
        .persistent()
        .get(&DataKey::Position(user.clone()))
        .unwrap_or(PositionState {
            asset: env.current_contract_address(),
            collateral: 0,
            debt: 0,
        })
}

fn save_position(env: &Env, user: &Address, pos: &PositionState) {
    let key = DataKey::Position(user.clone());
    env.storage().persistent().set(&key, pos);
    env.storage().persistent().extend_ttl(&key, 30 * 86_400, 120 * 86_400);
}

fn bump_instance(env: &Env) {
    env.storage().instance().extend_ttl(86_400, 30 * 86_400);
}

#[cfg(test)]
mod test;
