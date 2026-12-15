use crate::{DemoPool, DemoPoolClient, Error};
use registry::{Registry, RegistryClient};
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token, Address, BytesN, Env,
};

const UNIT: i128 = 10_000_000;

struct Fx<'a> {
    env: Env,
    pool: DemoPoolClient<'a>,
    registry: RegistryClient<'a>,
    usdc: Address,
    collateral: Address,
    user: Address,
    underwriter: Address,
    disputer: Address,
}

fn hash(env: &Env, b: u8) -> BytesN<32> {
    BytesN::from_array(env, &[b; 32])
}

fn setup<'a>() -> Fx<'a> {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let underwriter = Address::generate(&env);
    let resolver = Address::generate(&env);
    let treasury = Address::generate(&env);
    let user = Address::generate(&env);

    let usdc = env.register_stellar_asset_contract_v2(admin.clone()).address();
    let collateral = env.register_stellar_asset_contract_v2(admin.clone()).address();

    let registry_id = env.register(Registry, ());
    let registry = RegistryClient::new(&env, &registry_id);
    registry.init(
        &admin,
        &resolver,
        &treasury,
        &usdc,
        &(100 * UNIT),
        &3600,
        &86_400,
    );

    let token_admin = token::StellarAssetClient::new(&env, &usdc);
    token_admin.mint(&underwriter, &(10_000 * UNIT));
    token_admin.mint(&admin, &(1_000_000 * UNIT));
    token::StellarAssetClient::new(&env, &collateral).mint(&user, &(10_000 * UNIT));

    let now = env.ledger().timestamp();
    registry.attest(
        &underwriter,
        &collateral,
        &hash(&env, 1),
        &UNIT,          // nav 1.00
        &8_200_000,     // liquidation 0.82
        &5500,          // 55% max LTV
        &1,             // medium confidence
        &(now + 86_400),
        &(500 * UNIT),
    );

    let disputer = Address::generate(&env);
    token_admin.mint(&disputer, &(10_000 * UNIT));

    let pool_id = env.register(DemoPool, ());
    let pool = DemoPoolClient::new(&env, &pool_id);
    pool.init(&admin, &usdc, &registry_id);
    pool.fund(&(100_000 * UNIT));

    Fx {
        env,
        pool,
        registry,
        usdc,
        collateral,
        user,
        underwriter,
        disputer,
    }
}

#[test]
fn borrow_within_ltv_works() {
    let f = setup();
    f.pool.deposit_collateral(&f.user, &f.collateral, &(1_000 * UNIT));
    f.pool.borrow(&f.user, &(400 * UNIT));

    let pos = f.pool.position(&f.user);
    assert_eq!(pos.collateral, 1_000 * UNIT);
    assert_eq!(pos.debt, 400 * UNIT);
    // 1000 * 0.82 * 0.55 = 451
    assert_eq!(pos.max_borrow, 451 * UNIT);

    let balance = token::Client::new(&f.env, &f.usdc).balance(&f.user);
    assert_eq!(balance, 400 * UNIT);
}

#[test]
fn borrow_over_ltv_fails() {
    let f = setup();
    f.pool.deposit_collateral(&f.user, &f.collateral, &(1_000 * UNIT));
    let res = f.pool.try_borrow(&f.user, &(500 * UNIT));
    assert_eq!(res, Err(Ok(Error::OverLtv)));
}

#[test]
fn borrow_without_attestation_fails() {
    let f = setup();
    let other = f.env.register_stellar_asset_contract_v2(f.user.clone()).address();
    token::StellarAssetClient::new(&f.env, &other).mint(&f.user, &(1_000 * UNIT));
    f.pool.deposit_collateral(&f.user, &other, &(1_000 * UNIT));
    let res = f.pool.try_borrow(&f.user, &(10 * UNIT));
    assert_eq!(res, Err(Ok(Error::NoAttestation)));
}

#[test]
fn borrow_with_stale_attestation_fails() {
    let f = setup();
    f.pool.deposit_collateral(&f.user, &f.collateral, &(1_000 * UNIT));
    f.env.ledger().set_timestamp(f.env.ledger().timestamp() + 86_401);
    let res = f.pool.try_borrow(&f.user, &(10 * UNIT));
    assert_eq!(res, Err(Ok(Error::NoAttestation)));
}

#[test]
fn borrow_with_disputed_attestation_fails() {
    let f = setup();
    f.pool.deposit_collateral(&f.user, &f.collateral, &(1_000 * UNIT));
    f.registry.dispute(&f.disputer, &1, &(100 * UNIT), &hash(&f.env, 4));
    let res = f.pool.try_borrow(&f.user, &(10 * UNIT));
    assert_eq!(res, Err(Ok(Error::NoAttestation)));
}

#[test]
fn repay_then_withdraw_all() {
    let f = setup();
    f.pool.deposit_collateral(&f.user, &f.collateral, &(1_000 * UNIT));
    f.pool.borrow(&f.user, &(400 * UNIT));
    f.pool.repay(&f.user, &(400 * UNIT));
    assert_eq!(f.pool.position(&f.user).debt, 0);
    f.pool.withdraw_collateral(&f.user, &(1_000 * UNIT));
    let pos = f.pool.position(&f.user);
    assert_eq!(pos.collateral, 0);
    let balance = token::Client::new(&f.env, &f.collateral).balance(&f.user);
    assert_eq!(balance, 10_000 * UNIT);
}

#[test]
fn withdraw_that_breaks_ltv_fails() {
    let f = setup();
    f.pool.deposit_collateral(&f.user, &f.collateral, &(1_000 * UNIT));
    f.pool.borrow(&f.user, &(400 * UNIT));
    let res = f.pool.try_withdraw_collateral(&f.user, &(500 * UNIT));
    assert_eq!(res, Err(Ok(Error::OverLtv)));
}

#[test]
fn repay_more_than_debt_caps_at_debt() {
    let f = setup();
    f.pool.deposit_collateral(&f.user, &f.collateral, &(1_000 * UNIT));
    f.pool.borrow(&f.user, &(400 * UNIT));
    f.pool.repay(&f.user, &(1_000 * UNIT));
    assert_eq!(f.pool.position(&f.user).debt, 0);
}
