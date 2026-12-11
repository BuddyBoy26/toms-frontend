'use client'

import { useParams } from 'next/navigation'
import CounterGuaranteeForm from '@/components/CounterGuaranteeForm'

export default function Page() {
  const { id } = useParams<{ id: string }>()
  return <CounterGuaranteeForm id={id} />
}
