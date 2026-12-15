import {
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowData,
} from '@tanstack/react-table'
import { DataTableView, type DataTableRowWrapper } from '@cloudiful/ui/table'
import { useTranslation } from 'react-i18next'
import { EmptyState, LoadingState } from '@cloudiful/ui/feedback'

const dataTableFeatures = tableFeatures({})
export type DataTableColumn<TData extends RowData> = ColumnDef<
  typeof dataTableFeatures,
  TData
>

interface DataTableProps<TData extends RowData> {
  columns: DataTableColumn<TData>[]
  data: TData[]
  getRowId: (row: TData, index: number) => string
  loading?: boolean
  emptyTitle?: string
  emptyDescription?: string
  caption?: string
  wrapRow?: (
    row: TData,
    element: Parameters<
      DataTableRowWrapper<typeof dataTableFeatures, TData>
    >[1],
  ) => ReturnType<DataTableRowWrapper<typeof dataTableFeatures, TData>>
}

export function DataTable<TData extends RowData>({
  columns,
  data,
  getRowId,
  loading = false,
  emptyTitle,
  emptyDescription,
  caption,
  wrapRow,
}: DataTableProps<TData>) {
  const { t } = useTranslation()
  const table = useTable({
    features: dataTableFeatures,
    data,
    columns,
    getRowId: (row, index) => getRowId(row, index),
  })

  return (
    <DataTableView
      table={table}
      label={caption ?? emptyTitle ?? t('shared.empty.noData')}
      wrapRow={
        wrapRow ? (row, element) => wrapRow(row.original, element) : undefined
      }
      busy={loading}
      headerProps={() => ({ className: 'whitespace-nowrap' })}
      cellProps={() => ({ className: 'whitespace-nowrap' })}
      loadingContent={
        <LoadingState>{t('shared.dataTable.loading')}</LoadingState>
      }
      emptyContent={
        <EmptyState title={emptyTitle ?? t('shared.empty.noData')}>
          {emptyDescription}
        </EmptyState>
      }
    />
  )
}
