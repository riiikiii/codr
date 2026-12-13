pub mod engine;

use crate::engine::{QueryEngine, QueryPlan};

pub fn run_sample(sql: &str) -> QueryPlan {
    let engine = QueryEngine::new("primary");
    engine.compile(sql)
}
