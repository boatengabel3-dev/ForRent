import SavedProperties from '../shared/SavedProperties'

export default function Tenant({ page }: { page?: string }) {
  void page
  return <SavedProperties embedded />
}
