import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { Badge, Empty, TableSkeleton } from '../../components/Common'
import { fmtDateTime, ghs } from '../../lib/format'
import { statusTone } from '../../lib/constants'
import { verifyPaystackReference } from '../../lib/payments'
import { errMsg } from '../../lib/hooks'
import { useToast } from '../../lib/toast'
import type { Payment } from '../../lib/types'

export default function PaymentHistory() {
  const { profile } = useAuth(); const qc = useQueryClient(); const toast = useToast()
  const q = useQuery({ queryKey: ['my-payments', profile?.id], queryFn: async () => ((await supabase.from('payments').select('*').order('created_at', { ascending: false })).data ?? []) as Payment[] })
  const recheck = async (reference: string) => {
    try {
      const data = await verifyPaystackReference(reference)
      toast(data?.status === 'successful' ? 'Payment confirmed.' : `Status: ${data?.status ?? 'pending'}`, data?.status === 'successful' ? 'ok' : '')
      qc.invalidateQueries()
    } catch (e) {
      toast(errMsg(e), 'bad')
    }
  }
  if (q.isLoading) return <TableSkeleton rows={5} cols={5} />
  if (!q.data?.length) return <Empty title="No payments yet"><p>Your payments will be listed here with their Paystack references.</p></Empty>
  return (
    <div className="table-wrap"><table className="tbl"><thead><tr><th>Date</th><th>For</th><th>Amount</th><th>Status</th><th>Reference</th><th /></tr></thead><tbody>
      {q.data.map((p) => (
        <tr key={p.id}><td>{fmtDateTime(p.created_at)}</td><td>{p.payment_type === 'tenant_subscription' ? 'Search access' : 'Property listing'}</td><td>{ghs(p.amount)}</td>
          <td><Badge tone={statusTone(p.status)}>{p.status}</Badge>{p.refund_status !== 'none' && <> <Badge tone="warn">refund: {p.refund_status}</Badge></>}</td>
          <td className="small">{p.reference}</td><td>{p.status === 'pending' && <button className="btn btn-ghost btn-sm" onClick={() => recheck(p.reference)}>Check status</button>}</td></tr>
      ))}</tbody></table></div>
  )
}
