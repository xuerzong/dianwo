import type React from 'react'
import { redirect } from 'next/navigation'

const Page: React.FC = () => {
  redirect('/settings/account')
}

export default Page
