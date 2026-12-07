import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildSharedImportPlan } from '../dist/engine/buildDryRunReport.js'

test('shared planning validates and deduplicates active rows before creating actions', () => {
  const plan = buildSharedImportPlan(
    {
      active: [
        { 'Employee Number': '123', 'Legal First Name': 'First' },
        { 'Employee Number': '123', 'Legal First Name': 'Last' },
        { 'Legal First Name': 'No number' },
      ],
      leavers: [],
      promotions: [],
    },
    [],
  )

  assert.equal(plan.validation.active.missingEmployeeNumberCount, 1)
  assert.deepEqual(plan.duplicates.active.duplicateEmployeeNumbers, ['123'])
  assert.equal(plan.memberActionPlan.toCreate.length, 1)
  assert.equal(plan.memberActionPlan.toCreate[0].row.legalFirstName, 'Last')
})

test('unchanged active records produce no planned field or history changes', () => {
  const member = {
    memberId: 'member-1',
    employeeNumber: '123',
    isActive: true,
    legalFirstName: 'Alex',
    legalLastName: null,
    preferredName: null,
    workEmail: null,
    primaryPhone: null,
    location: null,
    assignmentName: null,
    unitTitle: null,
    brand: null,
    unitTier: null,
    dateOfBirth: null,
    gender: null,
    ethnicity: null,
    annualSalaryOrHourlyRate: null,
  }
  const plan = buildSharedImportPlan(
    {
      active: [{ 'Employee Number': '123', 'Legal First Name': 'Alex' }],
      leavers: [],
      promotions: [],
    },
    [member],
  )
  assert.equal(plan.memberActionPlan.toUpdate.length, 1)
  assert.equal(plan.coreMemberFieldUpdatePlan.summary.totalFieldUpdateCount, 0)
  assert.equal(plan.sensitiveDetailPlan.summary.totalFieldUpdateCount, 0)
  assert.deepEqual(plan.historyActionPlan.rows, [])
})

test('overlapping sheets do not plan status history when final status is unchanged', () => {
  const member = {
    memberId: 'member-1',
    employeeNumber: '123',
    isActive: false,
    legalFirstName: 'Alex',
    legalLastName: null,
    preferredName: null,
    workEmail: null,
    primaryPhone: null,
    location: null,
    assignmentName: null,
    unitTitle: null,
    brand: null,
    unitTier: null,
    dateOfBirth: null,
    gender: null,
    ethnicity: null,
    annualSalaryOrHourlyRate: null,
  }
  const plan = buildSharedImportPlan(
    {
      active: [{ 'Employee Number': '123', 'Legal First Name': 'Alex' }],
      leavers: [{ 'Employee Number': '123' }],
      promotions: [{ 'Person Number': '123' }],
    },
    [member],
  )
  assert.equal(plan.memberActionPlan.toInactivate.length, 2)
  assert.deepEqual(plan.historyActionPlan.rows, [])
})
