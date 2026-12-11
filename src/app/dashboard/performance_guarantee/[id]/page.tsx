'use client'

import { useParams } from 'next/navigation'
import GuaranteeForm from '@/components/GuaranteeForm'

export default function Page() {
  const { id } = useParams<{ id: string }>()
  return <GuaranteeForm type="PBG" id={id} />
}
