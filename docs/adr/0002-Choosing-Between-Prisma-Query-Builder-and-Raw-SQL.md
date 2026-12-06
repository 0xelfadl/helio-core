# Prisma Query Builder or Raw SQL?

To fetch tickets, should we use Prisma's query builder (ORM) or write the SQL ourselves?

## Option 1: Prisma Query Builder

Prisma is a good choice because it is type-safe and easy to maintain. However, our keyset pagination implementation requires comparing `(created_at, id)` with the last cursor. Prisma cannot express row-value comparisons directly, so we have to rewrite the condition as:

```sql
created_at < $1
OR (created_at = $1 AND id < $2)
```

One concern is that this rewritten comparison may cause PostgreSQL to choose a different query plan. Since this endpoint is performance-sensitive, we should measure whether there is any impact.

Another point is relation loading. If we write:

```ts
include: {
  requester: true,
  assignee: true,
}
```

Prisma does not create an N+1 query problem, but it still executes three queries internally: one query for the tickets and one query for each relation. Prisma batches these queries, but they are still multiple round trips to the database.

## Option 2: Raw SQL

The other option is to use raw SQL with `prisma.$queryRaw()`.

The main advantage is that all of our previous performance measurements remain valid because we execute the exact SQL that we benchmarked. We can also use `JOIN`s and return all the required data in a single query while still being protected from SQL injection through parameterized queries.

The downside is type safety. If we make a typo in a column name or the result shape changes, we will only discover the problem at runtime. We can reduce this risk by defining a TypeScript interface for the query result and adding an integration test against a real PostgreSQL database.

## Decision

We decided to use **raw SQL** because the **Tickets** endpoint is a hot path. Performance is more important than the convenience of the ORM in this case. Raw SQL gives us full control over the query, preserves the execution plans we already measured, allows us to use `JOIN`s to fetch everything in a single query, and still provides SQL injection protection through parameterized queries.