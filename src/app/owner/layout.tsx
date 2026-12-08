//==================================================================================================
//  1) DESCRIPTION
//    Layout — root layout for every /owner route, delegating entirely to rs7-shared's own
//    OwnerLayout (nav, styling, access gating).
//
//    Parameters:
//      children — the /owner page content for the current route
//==================================================================================================

import OwnerLayout from 'rs7-shared/OwnerLayout'

export default function Layout({ children }: { children: React.ReactNode }) {
  return <OwnerLayout>{children}</OwnerLayout>
}
