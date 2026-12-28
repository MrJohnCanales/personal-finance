export type Currency = 'NIO' | 'USD'
export type TransactionKind = 'income' | 'expense'
export type AccountKind = 'cash' | 'bank' | 'credit' | 'other'
export type RecurringFrequency = 'weekly' | 'monthly'
type Owned = { id: string; user_id: string }
export type Account = Owned & {
  name: string
  kind: AccountKind
  currency: Currency
  opening_balance_minor: number
}
export type Transfer = Owned & {
  from_account_id: string
  to_account_id: string
  currency: Currency
  amount_minor: number
  transfer_date: string
  description: string
}
export type Budget = Owned & {
  category_id: string
  kind: 'expense'
  currency: Currency
  month: string
  limit_minor: number
}
export type RecurringTransaction = Owned & {
  category_id: string
  account_id: string | null
  kind: TransactionKind
  currency: Currency
  amount_minor: number
  description: string
  frequency: RecurringFrequency
  next_due_date: string
  anchor_day: number
  active: boolean
}
export type SavingsGoal = Owned & {
  name: string
  currency: Currency
  target_minor: number
  saved_minor: number
  target_date: string | null
}

type Relationship<
  Name extends string,
  Columns extends string[],
  Relation extends string,
  Referenced extends string[],
> = {
  foreignKeyName: Name
  columns: Columns
  isOneToOne: false
  referencedRelation: Relation
  referencedColumns: Referenced
}

type PrivateTable<
  Row extends Owned,
  Relationships extends Relationship<string, string[], string, string[]>[] = [],
> = {
  Row: Row
  Insert: Omit<Row, 'id' | 'user_id'> & Partial<Owned>
  Update: Partial<Row>
  Relationships: Relationships
}

type Profile = {
  user_id: string
  display_name: string
  preferred_currency: Currency
  exchange_rate: number | null
}
type Category = {
  id: string
  user_id: string
  name: string
  kind: TransactionKind
}
type Transaction = {
  id: string
  user_id: string
  category_id: string
  kind: TransactionKind
  amount_minor: number
  currency: Currency
  description: string
  transaction_date: string
  created_at: string
  account_id: string | null
  recurring_id: string | null
  recurring_due_date: string | null
  exchange_rate: number | null
}

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile
        Insert: Partial<Profile>
        Update: Partial<Profile>
        Relationships: []
      }
      categories: {
        Row: Category
        Insert: Pick<Category, 'name' | 'kind'> &
          Partial<Pick<Category, 'id' | 'user_id'>>
        Update: Partial<Category>
        Relationships: []
      }
      transactions: {
        Row: Transaction
        Insert: Omit<
          Transaction,
          | 'id'
          | 'user_id'
          | 'description'
          | 'created_at'
          | 'account_id'
          | 'recurring_id'
          | 'recurring_due_date'
          | 'exchange_rate'
        > &
          Partial<
            Pick<
              Transaction,
              | 'id'
              | 'user_id'
              | 'description'
              | 'created_at'
              | 'account_id'
              | 'recurring_id'
              | 'recurring_due_date'
              | 'exchange_rate'
            >
          >
        Update: Partial<Transaction>
        Relationships: [
          {
            foreignKeyName: 'transactions_user_id_category_id_kind_fkey'
            columns: ['user_id', 'category_id', 'kind']
            isOneToOne: false
            referencedRelation: 'categories'
            referencedColumns: ['user_id', 'id', 'kind']
          },
          Relationship<
            'transactions_account_fk',
            ['user_id', 'account_id', 'currency'],
            'accounts',
            ['user_id', 'id', 'currency']
          >,
          Relationship<
            'transactions_recurring_fk',
            ['user_id', 'recurring_id'],
            'recurring_transactions',
            ['user_id', 'id']
          >,
        ]
      }
      accounts: PrivateTable<Account>
      transfers: PrivateTable<
        Transfer,
        [
          Relationship<
            'transfers_user_id_from_account_id_currency_fkey',
            ['user_id', 'from_account_id', 'currency'],
            'accounts',
            ['user_id', 'id', 'currency']
          >,
          Relationship<
            'transfers_user_id_to_account_id_currency_fkey',
            ['user_id', 'to_account_id', 'currency'],
            'accounts',
            ['user_id', 'id', 'currency']
          >,
        ]
      >
      budgets: PrivateTable<
        Budget,
        [
          Relationship<
            'budgets_user_id_category_id_kind_fkey',
            ['user_id', 'category_id', 'kind'],
            'categories',
            ['user_id', 'id', 'kind']
          >,
        ]
      >
      recurring_transactions: PrivateTable<
        RecurringTransaction,
        [
          Relationship<
            'recurring_transactions_user_id_category_id_kind_fkey',
            ['user_id', 'category_id', 'kind'],
            'categories',
            ['user_id', 'id', 'kind']
          >,
          Relationship<
            'recurring_transactions_user_id_account_id_currency_fkey',
            ['user_id', 'account_id', 'currency'],
            'accounts',
            ['user_id', 'id', 'currency']
          >,
        ]
      >
      savings_goals: PrivateTable<SavingsGoal>
    }
    Views: Record<never, never>
    Functions: {
      save_currency_preferences: {
        Args: { p_owner: string; p_currency: Currency; p_rate: number }
        Returns: undefined
      }
      consolidated_dashboard_snapshot: {
        Args: { p_owner: string; p_from: string | null; p_to: string }
        Returns: unknown
      }
      consolidated_report_snapshot: {
        Args: {
          p_owner: string
          p_currency: Currency | null
          p_from: string | null
          p_to: string
          p_previous_from: string | null
          p_previous_to: string | null
          p_granularity: 'month' | 'year'
        }
        Returns: unknown
      }
      account_balances: {
        Args: { p_owner: string; p_to: string }
        Returns: unknown
      }
      budget_snapshot: {
        Args: { p_owner: string; p_month: string }
        Returns: unknown
      }
      generate_due_transactions: {
        Args: { p_owner: string; p_through: string; p_template?: string | null }
        Returns: unknown
      }
    }
    Enums: Record<never, never>
    CompositeTypes: Record<never, never>
  }
}
