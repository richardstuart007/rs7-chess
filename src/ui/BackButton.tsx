'use client'

//==================================================================================================
//  1) DESCRIPTION
//    BackButton — "← Back" control styled to match MyBackHomeNav's own link, placed alongside
//    it. Unlike MyBackHomeNav's plain <a href>, this needs real click-time logic (pop the
//    sessionStorage back stack, override player/eco/opening/dateFrom with their current live
//    values) — see src/lib/backNav.ts.
//
//    Parameters:
//      fallback  — path to navigate to if the back stack is empty
//      label     — button text (default 'Back')
//      className — override classes, merged over MyButton's defaults (default neutralises
//                  MyButton's blue button look to match MyBackHomeNav's own link style)
//
//  3) CHANGE HISTORY
//    2026-12-11 — renders rs7-shared MyButton instead of a raw <button>; className is now
//                 passed as MyButton's overrideClass
//==================================================================================================

import { useRouter, useSearchParams } from 'next/navigation'
import { MyButton } from 'rs7-shared/MyButton'
import { popBackTarget } from '@/src/lib/backNav'

type BackButtonProps = {
  fallback: string
  label?: string
  className?: string
}

export default function BackButton({ fallback, label = 'Back', className = 'h-auto md:h-auto px-0 md:px-0 text-xs text-gray-500 hover:text-gray-700 bg-transparent hover:bg-transparent rounded-none' }: BackButtonProps) {
  const router = useRouter()
  const searchParams = useSearchParams()

  return (
    <MyButton
      type='button'
      onClick={() => router.push(popBackTarget(searchParams, fallback))}
      overrideClass={className}
    >
      ← {label}
    </MyButton>
  )
}
