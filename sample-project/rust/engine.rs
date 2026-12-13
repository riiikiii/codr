pub struct QueryPlan {
    pub target: String,
    pub statement: String,
}

pub trait Executor {
    fn execute(&self, plan: &QueryPlan) -> usize;
}

pub struct QueryEngine {
    name: String,
}

impl QueryEngine {
    pub fn new(name: &str) -> Self {
        Self { name: name.to_string() }
    }

    pub fn compile(&self, sql: &str) -> QueryPlan {
        QueryPlan {
            target: self.name.clone(),
            statement: sql.to_string(),
        }
    }
}

impl Executor for QueryEngine {
    fn execute(&self, plan: &QueryPlan) -> usize {
        plan.statement.len()
    }
}
