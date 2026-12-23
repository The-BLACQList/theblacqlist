/**
 * The word for every stored status an admin page shows (tickets 417 and 426).
 */
export const ADMIN_STATUS: Record<string, string> = {
  // Listing statuses
  pending: 'Pending',
  published: 'Published',
  rejected: 'Rejected',
  active: 'Active',
  draft: 'Draft',
  closed: 'Closed',
  // Claim statuses
  under_review: 'Under Review',
  approved: 'Approved',
  withdrawn: 'Withdrawn',
  // Trust tiers
  unclaimed: 'Unclaimed',
  claimed: 'Claimed',
  verified: 'Verified',
  certified: 'Certified',
  // Review statuses
  intake: 'Pending Review',
  pending_approval: 'Pending Approval',
  removed: 'Removed',
  // Queue statuses
  assigned: 'Assigned',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
  // problem_reports (supabase/migrations/20260921000000_problem_reports.sql)
  new: 'New',
  triaged: 'Triaged',
  fixed: 'Fixed',
  // category_requests (supabase/migrations/20261006000000_category_requests.sql)
  declined: 'Declined',
}
