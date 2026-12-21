export interface CommitteeMember {
  id: string
  membershipId: string
  name: string
  brand: string
  email: string
  isChair: boolean
}

export type CommitteeColor =
  | 'neutral'
  | 'yellow'
  | 'blue'
  | 'mint'
  | 'pink'
  | 'orange'
  | 'light-blue'
  | 'purple'
  | 'teal'

export interface CommitteeTag {
  id: string
  name: string
  abbreviation: string
  color: CommitteeColor
  displayOrder: number
}

export interface Committee {
  id: string
  name: string
  description: string
  abbreviation: string
  color: CommitteeColor
  displayOrder: number
  isArchived: boolean
  members: CommitteeMember[]
}

export interface CommitteeMembershipPayload {
  memberId: string
  committeeId: string
}

export interface CommitteePayload {
  name: string
  description: string
  abbreviation: string
  color: CommitteeColor
  displayOrder: number
}
