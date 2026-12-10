// Gerado por scripts/gerar-tipos-locais.mjs a partir de supabase/migrations. Não edite à mão.
// Com o projeto Supabase criado, pode ser substituído pela saída de `supabase gen types typescript`.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      auditoria: {
        Row: {
          id: number
          owner_id: string
          tabela: string
          registro_id: string | null
          acao: string
          antes: Json | null
          depois: Json | null
          criado_em: string
        }
        Insert: {
          id?: never
          owner_id?: string
          tabela: string
          registro_id?: string | null
          acao: string
          antes?: Json | null
          depois?: Json | null
          criado_em?: string
        }
        Update: {
          id?: never
          owner_id?: string
          tabela?: string
          registro_id?: string | null
          acao?: string
          antes?: Json | null
          depois?: Json | null
          criado_em?: string
        }
        Relationships: []
      }
      canais_venda: {
        Row: {
          id: string
          owner_id: string
          nome: string
          taxa_percentual: number
          comissao_percentual: number
          padrao_precificacao: boolean
          ativo: boolean
        }
        Insert: {
          id?: string
          owner_id?: string
          nome: string
          taxa_percentual?: number
          comissao_percentual?: number
          padrao_precificacao?: boolean
          ativo?: boolean
        }
        Update: {
          id?: string
          owner_id?: string
          nome?: string
          taxa_percentual?: number
          comissao_percentual?: number
          padrao_precificacao?: boolean
          ativo?: boolean
        }
        Relationships: []
      }
      categorias: {
        Row: {
          id: string
          owner_id: string
          tipo: string
          nome: string
          cor: string | null
        }
        Insert: {
          id?: string
          owner_id?: string
          tipo: string
          nome: string
          cor?: string | null
        }
        Update: {
          id?: string
          owner_id?: string
          tipo?: string
          nome?: string
          cor?: string | null
        }
        Relationships: []
      }
      clientes: {
        Row: {
          id: string
          owner_id: string
          codigo: string | null
          nome: string
          documento: string | null
          telefone: string | null
          email: string | null
          instagram: string | null
          endereco: string | null
          cidade: string | null
          uf: string | null
          data_nascimento: string | null
          ativo: boolean
          observacoes: string | null
          criado_em: string
          atualizado_em: string
          tamanhos: string | null
          preferencias: string | null
          aceita_mensagens: boolean
        }
        Insert: {
          id?: string
          owner_id?: string
          codigo?: string | null
          nome: string
          documento?: string | null
          telefone?: string | null
          email?: string | null
          instagram?: string | null
          endereco?: string | null
          cidade?: string | null
          uf?: string | null
          data_nascimento?: string | null
          ativo?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
          tamanhos?: string | null
          preferencias?: string | null
          aceita_mensagens?: boolean
        }
        Update: {
          id?: string
          owner_id?: string
          codigo?: string | null
          nome?: string
          documento?: string | null
          telefone?: string | null
          email?: string | null
          instagram?: string | null
          endereco?: string | null
          cidade?: string | null
          uf?: string | null
          data_nascimento?: string | null
          ativo?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
          tamanhos?: string | null
          preferencias?: string | null
          aceita_mensagens?: boolean
        }
        Relationships: []
      }
      configuracoes: {
        Row: {
          owner_id: string
          nome_loja: string
          faturamento_referencia_centavos: number
          fonte_faturamento: string
          metodo_rateio: string
          pecas_previstas_mes: number | null
          margem_padrao: number
          tolerancia_margem: number
          aliquota_imposto_venda: number
          atualizado_em: string
          valor_fixo_por_peca_centavos: number | null
        }
        Insert: {
          owner_id?: string
          nome_loja?: string
          faturamento_referencia_centavos?: number
          fonte_faturamento?: string
          metodo_rateio?: string
          pecas_previstas_mes?: number | null
          margem_padrao?: number
          tolerancia_margem?: number
          aliquota_imposto_venda?: number
          atualizado_em?: string
          valor_fixo_por_peca_centavos?: number | null
        }
        Update: {
          owner_id?: string
          nome_loja?: string
          faturamento_referencia_centavos?: number
          fonte_faturamento?: string
          metodo_rateio?: string
          pecas_previstas_mes?: number | null
          margem_padrao?: number
          tolerancia_margem?: number
          aliquota_imposto_venda?: number
          atualizado_em?: string
          valor_fixo_por_peca_centavos?: number | null
        }
        Relationships: []
      }
      contas_pagamentos: {
        Row: {
          id: string
          owner_id: string
          conta_id: string
          tipo: string
          estorno_de: string | null
          data: string
          valor_centavos: number
          forma: string | null
          observacao: string | null
          chave: string | null
          hash_requisicao: string | null
          criado_em: string
        }
        Insert: {
          id?: string
          owner_id?: string
          conta_id: string
          tipo?: string
          estorno_de?: string | null
          data: string
          valor_centavos: number
          forma?: string | null
          observacao?: string | null
          chave?: string | null
          hash_requisicao?: string | null
          criado_em?: string
        }
        Update: {
          id?: string
          owner_id?: string
          conta_id?: string
          tipo?: string
          estorno_de?: string | null
          data?: string
          valor_centavos?: number
          forma?: string | null
          observacao?: string | null
          chave?: string | null
          hash_requisicao?: string | null
          criado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "contas_pagamentos_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "contas_pagar"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contas_pagamentos_estorno_de_fkey"
            columns: ["estorno_de"]
            isOneToOne: false
            referencedRelation: "contas_pagamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      contas_pagar: {
        Row: {
          id: string
          owner_id: string
          despesa_id: string | null
          descricao: string
          categoria_id: string | null
          valor_centavos: number
          competencia: string
          vencimento: string
          pago_em: string | null
          observacoes: string | null
          criado_em: string
          atualizado_em: string
          pago_centavos: number
        }
        Insert: {
          id?: string
          owner_id?: string
          despesa_id?: string | null
          descricao: string
          categoria_id?: string | null
          valor_centavos: number
          competencia: string
          vencimento: string
          pago_em?: string | null
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
          pago_centavos?: number
        }
        Update: {
          id?: string
          owner_id?: string
          despesa_id?: string | null
          descricao?: string
          categoria_id?: string | null
          valor_centavos?: number
          competencia?: string
          vencimento?: string
          pago_em?: string | null
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
          pago_centavos?: number
        }
        Relationships: [
          {
            foreignKeyName: "contas_pagar_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contas_pagar_despesa_id_fkey"
            columns: ["despesa_id"]
            isOneToOne: false
            referencedRelation: "despesas"
            referencedColumns: ["id"]
          },
        ]
      }
      despesas: {
        Row: {
          id: string
          owner_id: string
          descricao: string
          categoria_id: string | null
          valor_centavos: number
          periodicidade: string
          tipo: string
          data_referencia: string
          ativa: boolean
          observacoes: string | null
          criado_em: string
          atualizado_em: string
          dia_vencimento: number | null
        }
        Insert: {
          id?: string
          owner_id?: string
          descricao: string
          categoria_id?: string | null
          valor_centavos: number
          periodicidade: string
          tipo?: string
          data_referencia?: string
          ativa?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
          dia_vencimento?: number | null
        }
        Update: {
          id?: string
          owner_id?: string
          descricao?: string
          categoria_id?: string | null
          valor_centavos?: number
          periodicidade?: string
          tipo?: string
          data_referencia?: string
          ativa?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
          dia_vencimento?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "despesas_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias"
            referencedColumns: ["id"]
          },
        ]
      }
      devolucao_itens: {
        Row: {
          id: string
          owner_id: string
          devolucao_id: string
          pedido_item_id: string
          quantidade: number
          voltou_estoque: boolean
          valor_centavos: number
        }
        Insert: {
          id?: string
          owner_id?: string
          devolucao_id: string
          pedido_item_id: string
          quantidade: number
          voltou_estoque?: boolean
          valor_centavos: number
        }
        Update: {
          id?: string
          owner_id?: string
          devolucao_id?: string
          pedido_item_id?: string
          quantidade?: number
          voltou_estoque?: boolean
          valor_centavos?: number
        }
        Relationships: [
          {
            foreignKeyName: "devolucao_itens_devolucao_id_fkey"
            columns: ["devolucao_id"]
            isOneToOne: false
            referencedRelation: "devolucoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devolucao_itens_pedido_item_id_fkey"
            columns: ["pedido_item_id"]
            isOneToOne: false
            referencedRelation: "pedido_itens"
            referencedColumns: ["id"]
          },
        ]
      }
      devolucoes: {
        Row: {
          id: string
          owner_id: string
          numero: number
          pedido_id: string
          data: string
          tipo: string
          destino: string
          forma_pagamento_id: string | null
          valor_centavos: number
          motivo: string | null
          chave_idempotencia: string | null
          criado_em: string
          hash_requisicao: string | null
        }
        Insert: {
          id?: string
          owner_id?: string
          numero?: never
          pedido_id: string
          data?: string
          tipo: string
          destino: string
          forma_pagamento_id?: string | null
          valor_centavos: number
          motivo?: string | null
          chave_idempotencia?: string | null
          criado_em?: string
          hash_requisicao?: string | null
        }
        Update: {
          id?: string
          owner_id?: string
          numero?: never
          pedido_id?: string
          data?: string
          tipo?: string
          destino?: string
          forma_pagamento_id?: string | null
          valor_centavos?: number
          motivo?: string | null
          chave_idempotencia?: string | null
          criado_em?: string
          hash_requisicao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "devolucoes_forma_pagamento_id_fkey"
            columns: ["forma_pagamento_id"]
            isOneToOne: false
            referencedRelation: "formas_pagamento"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devolucoes_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos"
            referencedColumns: ["id"]
          },
        ]
      }
      eventos_recalculo: {
        Row: {
          id: string
          owner_id: string
          origem: string
          origem_id: string | null
          descricao: string
          relatorio: Json
          aprovados: string[]
          criado_em: string
          revisado_em: string | null
        }
        Insert: {
          id?: string
          owner_id?: string
          origem: string
          origem_id?: string | null
          descricao: string
          relatorio?: Json
          aprovados?: string[]
          criado_em?: string
          revisado_em?: string | null
        }
        Update: {
          id?: string
          owner_id?: string
          origem?: string
          origem_id?: string | null
          descricao?: string
          relatorio?: Json
          aprovados?: string[]
          criado_em?: string
          revisado_em?: string | null
        }
        Relationships: []
      }
      fechamentos_caixa: {
        Row: {
          id: string
          owner_id: string
          dia: string
          abertura_centavos: number
          retiradas_centavos: number
          esperado_dinheiro_centavos: number
          contado_dinheiro_centavos: number
          diferenca_centavos: number | null
          resumo: Json
          observacoes: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          owner_id?: string
          dia: string
          abertura_centavos?: number
          retiradas_centavos?: number
          esperado_dinheiro_centavos: number
          contado_dinheiro_centavos: number
          diferenca_centavos?: never
          resumo?: Json
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          owner_id?: string
          dia?: string
          abertura_centavos?: number
          retiradas_centavos?: number
          esperado_dinheiro_centavos?: number
          contado_dinheiro_centavos?: number
          diferenca_centavos?: never
          resumo?: Json
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: []
      }
      formas_pagamento: {
        Row: {
          id: string
          owner_id: string
          nome: string
          taxa_percentual: number
          taxa_fixa_centavos: number
          padrao_precificacao: boolean
          ativa: boolean
        }
        Insert: {
          id?: string
          owner_id?: string
          nome: string
          taxa_percentual?: number
          taxa_fixa_centavos?: number
          padrao_precificacao?: boolean
          ativa?: boolean
        }
        Update: {
          id?: string
          owner_id?: string
          nome?: string
          taxa_percentual?: number
          taxa_fixa_centavos?: number
          padrao_precificacao?: boolean
          ativa?: boolean
        }
        Relationships: []
      }
      fornecedores: {
        Row: {
          id: string
          owner_id: string
          codigo: string | null
          nome: string
          nome_fantasia: string | null
          documento: string | null
          contato: string | null
          telefone: string | null
          email: string | null
          endereco: string | null
          cidade: string | null
          uf: string | null
          prazo_pagamento_dias: number | null
          ativo: boolean
          observacoes: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          owner_id?: string
          codigo?: string | null
          nome: string
          nome_fantasia?: string | null
          documento?: string | null
          contato?: string | null
          telefone?: string | null
          email?: string | null
          endereco?: string | null
          cidade?: string | null
          uf?: string | null
          prazo_pagamento_dias?: number | null
          ativo?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          owner_id?: string
          codigo?: string | null
          nome?: string
          nome_fantasia?: string | null
          documento?: string | null
          contato?: string | null
          telefone?: string | null
          email?: string | null
          endereco?: string | null
          cidade?: string | null
          uf?: string | null
          prazo_pagamento_dias?: number | null
          ativo?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: []
      }
      historico_precos: {
        Row: {
          id: string
          owner_id: string
          produto_id: string
          campo: string
          valor_anterior_centavos: number | null
          valor_novo_centavos: number | null
          margem_anterior: number | null
          margem_nova: number | null
          motivo: string | null
          evento_recalculo_id: string | null
          criado_em: string
        }
        Insert: {
          id?: string
          owner_id?: string
          produto_id: string
          campo: string
          valor_anterior_centavos?: number | null
          valor_novo_centavos?: number | null
          margem_anterior?: number | null
          margem_nova?: number | null
          motivo?: string | null
          evento_recalculo_id?: string | null
          criado_em?: string
        }
        Update: {
          id?: string
          owner_id?: string
          produto_id?: string
          campo?: string
          valor_anterior_centavos?: number | null
          valor_novo_centavos?: number | null
          margem_anterior?: number | null
          margem_nova?: number | null
          motivo?: string | null
          evento_recalculo_id?: string | null
          criado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "historico_evento_fk"
            columns: ["evento_recalculo_id"]
            isOneToOne: false
            referencedRelation: "eventos_recalculo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historico_precos_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id"]
          },
        ]
      }
      metas: {
        Row: {
          id: string
          owner_id: string
          mes: string
          faturamento_centavos: number
          pecas: number | null
          observacoes: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          owner_id?: string
          mes: string
          faturamento_centavos: number
          pecas?: number | null
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          owner_id?: string
          mes?: string
          faturamento_centavos?: number
          pecas?: number | null
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: []
      }
      movimentacoes_estoque: {
        Row: {
          id: string
          owner_id: string
          variante_id: string
          tipo: string
          quantidade: number
          custo_unitario_centavos: number | null
          documento: string | null
          pedido_id: string | null
          observacao: string | null
          data: string
        }
        Insert: {
          id?: string
          owner_id?: string
          variante_id: string
          tipo: string
          quantidade: number
          custo_unitario_centavos?: number | null
          documento?: string | null
          pedido_id?: string | null
          observacao?: string | null
          data?: string
        }
        Update: {
          id?: string
          owner_id?: string
          variante_id?: string
          tipo?: string
          quantidade?: number
          custo_unitario_centavos?: number | null
          documento?: string | null
          pedido_id?: string | null
          observacao?: string | null
          data?: string
        }
        Relationships: [
          {
            foreignKeyName: "mov_pedido_fk"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimentacoes_estoque_variante_id_fkey"
            columns: ["variante_id"]
            isOneToOne: false
            referencedRelation: "produto_variantes"
            referencedColumns: ["id"]
          },
        ]
      }
      pedido_itens: {
        Row: {
          id: string
          owner_id: string
          pedido_id: string
          variante_id: string
          descricao_snapshot: string
          quantidade: number
          preco_unitario_centavos: number
          desconto_centavos: number
          custo_unitario_snapshot_centavos: number
          fixo_por_peca_snapshot_centavos: number
          preco_tabela_snapshot_centavos: number | null
        }
        Insert: {
          id?: string
          owner_id?: string
          pedido_id: string
          variante_id: string
          descricao_snapshot: string
          quantidade: number
          preco_unitario_centavos: number
          desconto_centavos?: number
          custo_unitario_snapshot_centavos: number
          fixo_por_peca_snapshot_centavos?: number
          preco_tabela_snapshot_centavos?: number | null
        }
        Update: {
          id?: string
          owner_id?: string
          pedido_id?: string
          variante_id?: string
          descricao_snapshot?: string
          quantidade?: number
          preco_unitario_centavos?: number
          desconto_centavos?: number
          custo_unitario_snapshot_centavos?: number
          fixo_por_peca_snapshot_centavos?: number
          preco_tabela_snapshot_centavos?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pedido_itens_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedido_itens_variante_id_fkey"
            columns: ["variante_id"]
            isOneToOne: false
            referencedRelation: "produto_variantes"
            referencedColumns: ["id"]
          },
        ]
      }
      pedido_pagamentos: {
        Row: {
          id: string
          owner_id: string
          pedido_id: string
          forma_pagamento_id: string | null
          devolucao_id: string | null
          valor_centavos: number
          parcelas: number
          taxa_snapshot: number
          taxa_fixa_snapshot_centavos: number
          forma_nome_snapshot: string | null
        }
        Insert: {
          id?: string
          owner_id?: string
          pedido_id: string
          forma_pagamento_id?: string | null
          devolucao_id?: string | null
          valor_centavos: number
          parcelas?: number
          taxa_snapshot?: number
          taxa_fixa_snapshot_centavos?: number
          forma_nome_snapshot?: string | null
        }
        Update: {
          id?: string
          owner_id?: string
          pedido_id?: string
          forma_pagamento_id?: string | null
          devolucao_id?: string | null
          valor_centavos?: number
          parcelas?: number
          taxa_snapshot?: number
          taxa_fixa_snapshot_centavos?: number
          forma_nome_snapshot?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pedido_pagamentos_devolucao_id_fkey"
            columns: ["devolucao_id"]
            isOneToOne: false
            referencedRelation: "devolucoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedido_pagamentos_forma_pagamento_id_fkey"
            columns: ["forma_pagamento_id"]
            isOneToOne: false
            referencedRelation: "formas_pagamento"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedido_pagamentos_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos"
            referencedColumns: ["id"]
          },
        ]
      }
      pedidos: {
        Row: {
          id: string
          owner_id: string
          numero: number
          cliente_id: string | null
          canal_id: string | null
          forma_pagamento_id: string | null
          data: string
          status: string
          desconto_pedido_centavos: number
          taxa_pagamento_snapshot: number
          taxa_fixa_pagamento_snapshot_centavos: number
          taxa_canal_snapshot: number
          comissao_snapshot: number
          imposto_snapshot: number
          rf_snapshot: number
          observacoes: string | null
          criado_em: string
          chave_idempotencia: string | null
          hash_requisicao: string | null
        }
        Insert: {
          id?: string
          owner_id?: string
          numero?: never
          cliente_id?: string | null
          canal_id?: string | null
          forma_pagamento_id?: string | null
          data?: string
          status?: string
          desconto_pedido_centavos?: number
          taxa_pagamento_snapshot?: number
          taxa_fixa_pagamento_snapshot_centavos?: number
          taxa_canal_snapshot?: number
          comissao_snapshot?: number
          imposto_snapshot?: number
          rf_snapshot?: number
          observacoes?: string | null
          criado_em?: string
          chave_idempotencia?: string | null
          hash_requisicao?: string | null
        }
        Update: {
          id?: string
          owner_id?: string
          numero?: never
          cliente_id?: string | null
          canal_id?: string | null
          forma_pagamento_id?: string | null
          data?: string
          status?: string
          desconto_pedido_centavos?: number
          taxa_pagamento_snapshot?: number
          taxa_fixa_pagamento_snapshot_centavos?: number
          taxa_canal_snapshot?: number
          comissao_snapshot?: number
          imposto_snapshot?: number
          rf_snapshot?: number
          observacoes?: string | null
          criado_em?: string
          chave_idempotencia?: string | null
          hash_requisicao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pedidos_canal_id_fkey"
            columns: ["canal_id"]
            isOneToOne: false
            referencedRelation: "canais_venda"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedidos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedidos_forma_pagamento_id_fkey"
            columns: ["forma_pagamento_id"]
            isOneToOne: false
            referencedRelation: "formas_pagamento"
            referencedColumns: ["id"]
          },
        ]
      }
      produto_variantes: {
        Row: {
          id: string
          owner_id: string
          produto_id: string
          sku: string
          tamanho: string | null
          cor: string | null
          estoque_minimo: number
          ativo: boolean
        }
        Insert: {
          id?: string
          owner_id?: string
          produto_id: string
          sku: string
          tamanho?: string | null
          cor?: string | null
          estoque_minimo?: number
          ativo?: boolean
        }
        Update: {
          id?: string
          owner_id?: string
          produto_id?: string
          sku?: string
          tamanho?: string | null
          cor?: string | null
          estoque_minimo?: number
          ativo?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "produto_variantes_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id"]
          },
        ]
      }
      produtos: {
        Row: {
          id: string
          owner_id: string
          sku: string
          nome: string
          categoria_id: string | null
          fornecedor_id: string | null
          colecao: string | null
          imagem_url: string | null
          custo_aquisicao_centavos: number | null
          frete_rateado_centavos: number
          embalagem_centavos: number
          outros_custos_centavos: number
          margem_desejada: number | null
          preco_praticado_centavos: number | null
          ativo: boolean
          observacoes: string | null
          criado_em: string
          atualizado_em: string
          fotos: string[]
        }
        Insert: {
          id?: string
          owner_id?: string
          sku: string
          nome: string
          categoria_id?: string | null
          fornecedor_id?: string | null
          colecao?: string | null
          imagem_url?: string | null
          custo_aquisicao_centavos?: number | null
          frete_rateado_centavos?: number
          embalagem_centavos?: number
          outros_custos_centavos?: number
          margem_desejada?: number | null
          preco_praticado_centavos?: number | null
          ativo?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
          fotos?: string[]
        }
        Update: {
          id?: string
          owner_id?: string
          sku?: string
          nome?: string
          categoria_id?: string | null
          fornecedor_id?: string | null
          colecao?: string | null
          imagem_url?: string | null
          custo_aquisicao_centavos?: number | null
          frete_rateado_centavos?: number
          embalagem_centavos?: number
          outros_custos_centavos?: number
          margem_desejada?: number | null
          preco_praticado_centavos?: number | null
          ativo?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
          fotos?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "produtos_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produtos_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefas: {
        Row: {
          id: string
          owner_id: string
          titulo: string
          descricao: string | null
          categoria_id: string | null
          inicio: string
          fim: string | null
          dia_inteiro: boolean
          prioridade: string
          status: string
          recorrencia: string | null
          origem: string | null
          origem_id: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          owner_id?: string
          titulo: string
          descricao?: string | null
          categoria_id?: string | null
          inicio: string
          fim?: string | null
          dia_inteiro?: boolean
          prioridade?: string
          status?: string
          recorrencia?: string | null
          origem?: string | null
          origem_id?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          owner_id?: string
          titulo?: string
          descricao?: string | null
          categoria_id?: string | null
          inicio?: string
          fim?: string | null
          dia_inteiro?: boolean
          prioridade?: string
          status?: string
          recorrencia?: string | null
          origem?: string | null
          origem_id?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "tarefas_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      estoque_saldos: {
        Row: {
          variante_id: string | null
          owner_id: string | null
          produto_id: string | null
          sku: string | null
          tamanho: string | null
          cor: string | null
          estoque_minimo: number | null
          saldo: number | null
          abaixo_minimo: boolean | null
        }
        Relationships: []
      }
    }
    Functions: {
      ajustar_estoque: {
        Args: {
          p_variante_id: string
          p_saldo_contado: number
          p_observacao?: string
        }
        Returns: number
      }
      aplicar_reajuste: {
        Args: {
          p_evento_id: string
          p_itens: Json
        }
        Returns: number
      }
      cancelar_pedido: {
        Args: {
          p_pedido_id: string
          p_motivo?: string
        }
        Returns: string
      }
      conferir_integridade: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      despesas_fixas_mensais_centavos: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      estornar_pagamento_conta: {
        Args: {
          p_pagamento_id: string
          p_motivo: string
        }
        Returns: string
      }
      gerar_contas_do_mes: {
        Args: {
          p_mes: string
        }
        Returns: number
      }
      importar_planilha: {
        Args: {
          p_dados: Json
        }
        Returns: Json
      }
      registrar_devolucao: {
        Args: {
          p_chave: string
          p_pedido_id: string
          p_itens: Json
          p_tipo: string
          p_destino: string
          p_forma_pagamento_id?: string
          p_motivo?: string
        }
        Returns: string
      }
      registrar_entrada: {
        Args: {
          p_itens: Json
          p_documento?: string
          p_observacao?: string
          p_atualizar_custo?: boolean
        }
        Returns: number
      }
      registrar_pagamento_conta: {
        Args: {
          p_chave: string
          p_conta_id: string
          p_data: string
          p_valor_centavos: number
          p_forma: string
          p_observacao?: string
        }
        Returns: string
      }
      registrar_venda: {
        Args: {
          p_itens: Json
          p_forma_pagamento_id: string
          p_canal_id?: string
          p_cliente_id?: string
          p_desconto_pedido_centavos?: number
          p_permitir_estoque_negativo?: boolean
          p_observacoes?: string
        }
        Returns: string
      }
      registrar_venda_completa: {
        Args: {
          p_chave: string
          p_itens: Json
          p_pagamentos: Json
          p_canal_id?: string
          p_cliente_id?: string
          p_desconto_pedido_centavos?: number
          p_permitir_estoque_negativo?: boolean
          p_observacoes?: string
        }
        Returns: string
      }
      registrar_venda_unica: {
        Args: {
          p_chave: string
          p_itens: Json
          p_forma_pagamento_id: string
          p_canal_id?: string
          p_cliente_id?: string
          p_desconto_pedido_centavos?: number
          p_permitir_estoque_negativo?: boolean
          p_observacoes?: string
        }
        Returns: string
      }
      saldo_vale: {
        Args: {
          p_devolucao_id: string
        }
        Returns: number
      }
      salvar_produto: {
        Args: {
          p_produto: Json
          p_variantes: Json
        }
        Returns: string
      }
      salvar_produto_com_estoque: {
        Args: {
          p_produto: Json
          p_variantes: Json
          p_documento?: string
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type PublicSchema = Database["public"]

export type Tables<T extends keyof (PublicSchema["Tables"] & PublicSchema["Views"])> =
  (PublicSchema["Tables"] & PublicSchema["Views"])[T] extends { Row: infer R } ? R : never

export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"]

export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"]
