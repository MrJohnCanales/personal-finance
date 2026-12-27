export type Currency = 'NIO' | 'USD'
export type TransactionKind = 'income' | 'expense'

type Profile = {
  user_id: string
  display_name: string
  preferred_currency: Currency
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
          'id' | 'user_id' | 'description' | 'created_at'
        > &
          Partial<
            Pick<Transaction, 'id' | 'user_id' | 'description' | 'created_at'>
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
        ]
      }
    }
    Views: Record<never, never>
    Functions: {
      dashboard_snapshot: {
        Args: { p_owner: string; p_from: string | null; p_to: string }
        Returns: unknown
      }
      report_snapshot: {
        Args: {
          p_owner: string
          p_currency: Currency
          p_from: string | null
          p_to: string
          p_previous_from: string | null
          p_previous_to: string | null
          p_granularity: 'month' | 'year'
        }
        Returns: unknown
      }
    }
    Enums: Record<never, never>
    CompositeTypes: Record<never, never>
  }
}
