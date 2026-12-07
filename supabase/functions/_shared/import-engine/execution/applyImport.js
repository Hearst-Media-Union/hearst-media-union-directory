import { createClient } from '@supabase/supabase-js';
import { loadWorkbook, loadWorkbookFromBuffer } from '../workbook/loadWorkbook.js';
import { getExistingMembers } from '../adapters/getExistingMembers.js';
import { buildSharedImportPlan } from '../engine/buildDryRunReport.js';
function createImportClient() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key)
        throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    return createClient(url, key);
}
function countProcessedRows(workbook) {
    return (workbook.rows.active.length + workbook.rows.leavers.length + workbook.rows.promotions.length);
}
function buildActiveSnapshots(importBatchId, rows, rawRows) {
    return rows.map((row, index) => ({
        import_batch_id: importBatchId,
        employee_number: row.employeeNumber,
        source_sheet: 'active_members',
        source_action_name: null,
        source_row_json: rawRows[index],
        legal_first_name: row.legalFirstName,
        legal_last_name: row.legalLastName,
        work_email: row.workEmail,
        location: row.location,
        assignment_name: row.assignmentName,
        unit_title: row.unitTitle,
        brand: row.brand,
        unit_tier: row.unitTier,
    }));
}
function buildLeaverSnapshots(importBatchId, rows, rawRows) {
    return rows.map((row, index) => ({
        import_batch_id: importBatchId,
        employee_number: row.employeeNumber,
        source_sheet: 'recent_leavers',
        source_action_name: row.sourceActionName,
        source_row_json: rawRows[index],
        legal_first_name: row.legalFirstName,
        legal_last_name: row.legalLastName,
        work_email: row.workEmail,
        location: row.location,
        assignment_name: null,
        unit_title: row.unitTitle,
        brand: row.brand,
        unit_tier: row.unitTier,
    }));
}
function buildPromotionSnapshots(importBatchId, rows, rawRows) {
    return rows.map((row, index) => ({
        import_batch_id: importBatchId,
        employee_number: row.employeeNumber,
        source_sheet: 'promoted_out',
        source_action_name: null,
        source_row_json: rawRows[index],
        legal_first_name: row.legalFirstName,
        legal_last_name: row.legalLastName,
        work_email: null,
        location: row.location,
        assignment_name: null,
        unit_title: row.newTitle,
        brand: row.brand,
        unit_tier: null,
    }));
}
function buildSensitiveDetailRows(activeRows, existingByEmployeeNumber, plannedEmployeeNumbers) {
    return activeRows
        .filter((row) => row.employeeNumber && plannedEmployeeNumbers.has(row.employeeNumber))
        .map((row) => {
        const existing = existingByEmployeeNumber.get(row.employeeNumber);
        if (!existing) {
            return null;
        }
        return {
            member_id: existing.memberId,
            annual_salary_or_hourly_rate: row.annualSalaryOrHourlyRate,
            date_of_birth: row.dateOfBirth,
            gender: row.gender,
            ethnicity: row.ethnicity,
        };
    })
        .filter((row) => row !== null);
}
export async function applyImport(input) {
    return applyLoadedWorkbook(loadWorkbook(input.workbookPath), input, createImportClient());
}
export async function applyImportBuffer(buffer, input, supabase) {
    return applyLoadedWorkbook(loadWorkbookFromBuffer(buffer), input, supabase);
}
async function applyLoadedWorkbook(workbook, input, supabase) {
    const processedCount = countProcessedRows(workbook);
    const existingMembers = await getExistingMembers(workbook.rows, supabase);
    const plan = buildSharedImportPlan(workbook.rows, existingMembers);
    const activeRows = plan.dedupedRows.active;
    const membersToCreate = plan.memberActionPlan.toCreate.map((action) => action.row);
    const membersToUpdate = plan.memberActionPlan.toUpdate.map((action) => action.row);
    const existingByEmployeeNumber = new Map(existingMembers.map((member) => [member.employeeNumber, member]));
    // create import batch
    const { data, error } = await supabase
        .from('import_batches')
        .insert({
        month_label: input.monthLabel,
        source_filename: input.sourceFilename,
        uploaded_by: input.uploadedByUserProfileId ?? null,
        status: 'processing',
        processed_count: processedCount,
    })
        .select('id')
        .single();
    if (error) {
        throw new Error(`Failed to create import batch: ${error.message}`);
    }
    const importBatchId = data?.id ?? null;
    if (!importBatchId) {
        throw new Error('Import batch was created without an id');
    }
    try {
        let inactiveCount = 0;
        let historyRowCount = 0;
        const snapshotRows = [
            ...buildActiveSnapshots(importBatchId, plan.mappedRows.active, workbook.rows.active),
            ...buildLeaverSnapshots(importBatchId, plan.mappedRows.leavers, workbook.rows.leavers),
            ...buildPromotionSnapshots(importBatchId, plan.mappedRows.promotions, workbook.rows.promotions),
        ];
        if (snapshotRows.length > 0) {
            const { error: snapshotInsertError } = await supabase
                .from('import_snapshots')
                .insert(snapshotRows);
            if (snapshotInsertError) {
                throw new Error(`Failed to create import snapshots: ${snapshotInsertError.message}`);
            }
        }
        // create members
        if (membersToCreate.length > 0) {
            const { data: createdMembers, error: insertMembersError } = await supabase
                .from('members')
                .insert(membersToCreate.map((row) => ({
                employee_number: row.employeeNumber,
                member_source: 'hearst_import',
                is_active: true,
                inactive_reason: null,
                inactive_at: null,
                legal_first_name: row.legalFirstName,
                legal_last_name: row.legalLastName,
                preferred_name: row.preferredName,
                work_email: row.workEmail,
                primary_phone: row.primaryPhone,
                location: row.location,
                assignment_name: row.assignmentName,
                unit_title: row.unitTitle,
                brand: row.brand,
                unit_tier: row.unitTier,
                last_seen_import_batch_id: importBatchId,
            })))
                .select(`
            id,
            employee_number,
            is_active,
            legal_first_name,
            legal_last_name,
            preferred_name,
            work_email,
            primary_phone,
            location,
            assignment_name,
            unit_title,
            brand,
            unit_tier
          `);
            if (insertMembersError) {
                throw new Error(`Failed to create members: ${insertMembersError.message}`);
            }
            if ((createdMembers ?? []).length !== membersToCreate.length) {
                throw new Error('Created members were not all returned by the database');
            }
            for (const member of createdMembers ?? []) {
                if (!member.employee_number) {
                    continue;
                }
                existingByEmployeeNumber.set(member.employee_number, {
                    memberId: member.id,
                    employeeNumber: member.employee_number,
                    isActive: member.is_active,
                    legalFirstName: member.legal_first_name,
                    legalLastName: member.legal_last_name,
                    preferredName: member.preferred_name,
                    workEmail: member.work_email,
                    primaryPhone: member.primary_phone,
                    location: member.location,
                    assignmentName: member.assignment_name,
                    unitTitle: member.unit_title,
                    brand: member.brand,
                    unitTier: member.unit_tier,
                    dateOfBirth: null,
                    gender: null,
                    ethnicity: null,
                    annualSalaryOrHourlyRate: null,
                });
            }
        }
        // update existing members from active sheet
        for (const row of membersToUpdate) {
            if (!row.employeeNumber) {
                continue;
            }
            const existingMember = existingByEmployeeNumber.get(row.employeeNumber);
            if (!existingMember) {
                continue;
            }
            const { error: updateMemberError } = await supabase
                .from('members')
                .update({
                is_active: true,
                inactive_reason: null,
                inactive_at: null,
                legal_first_name: row.legalFirstName,
                legal_last_name: row.legalLastName,
                preferred_name: row.preferredName,
                work_email: row.workEmail,
                primary_phone: row.primaryPhone,
                location: row.location,
                assignment_name: row.assignmentName,
                unit_title: row.unitTitle,
                brand: row.brand,
                unit_tier: row.unitTier,
                last_seen_import_batch_id: importBatchId,
            })
                .eq('id', existingMember.memberId);
            if (updateMemberError) {
                throw new Error(`Failed to update member ${existingMember.memberId}: ${updateMemberError.message}`);
            }
            existingByEmployeeNumber.set(row.employeeNumber, {
                ...existingMember,
                isActive: true,
                legalFirstName: row.legalFirstName,
                legalLastName: row.legalLastName,
                preferredName: row.preferredName,
                workEmail: row.workEmail,
                primaryPhone: row.primaryPhone,
                location: row.location,
                assignmentName: row.assignmentName,
                unitTitle: row.unitTitle,
                brand: row.brand,
                unitTier: row.unitTier,
            });
        }
        // Apply later sheets in the same order as the shared plan.
        for (const action of plan.memberActionPlan.toInactivate) {
            const member = existingByEmployeeNumber.get(action.employeeNumber);
            if (!member)
                throw new Error(`Missing member for planned inactivation: ${action.employeeNumber}`);
            const row = action.row;
            const inactiveReason = action.reason === 'promotion'
                ? 'promoted_out_of_union'
                : 'sourceActionName' in row && row.sourceActionName
                    ? row.sourceActionName.trim().toLowerCase().replace(/\s+/g, '_')
                    : 'left_company';
            const { error } = await supabase
                .from('members')
                .update({
                is_active: false,
                inactive_reason: inactiveReason,
                inactive_at: row.inactiveAt,
                last_seen_import_batch_id: importBatchId,
            })
                .eq('id', member.memberId);
            if (error)
                throw new Error(`Failed to inactivate member ${member.memberId}: ${error.message}`);
            existingByEmployeeNumber.set(action.employeeNumber, { ...member, isActive: false });
            inactiveCount++;
        }
        const sensitiveFields = new Set([
            'annualSalaryOrHourlyRate',
            'dateOfBirth',
            'gender',
            'ethnicity',
        ]);
        const sensitiveEmployeeNumbers = new Set(plan.sensitiveDetailPlan.toUpdate
            .filter((action) => action.updates.some((update) => sensitiveFields.has(update.field)))
            .map((action) => action.employeeNumber));
        for (const action of plan.memberActionPlan.toCreate) {
            if (action.row.annualSalaryOrHourlyRate !== null ||
                action.row.dateOfBirth !== null ||
                action.row.gender !== null ||
                action.row.ethnicity !== null) {
                sensitiveEmployeeNumbers.add(action.employeeNumber);
            }
        }
        const sensitiveRows = buildSensitiveDetailRows(activeRows, existingByEmployeeNumber, sensitiveEmployeeNumbers);
        const historyRows = plan.historyActionPlan.rows.map((action) => {
            const member = existingByEmployeeNumber.get(action.employeeNumber);
            if (!member)
                throw new Error(`Missing member for planned history: ${action.employeeNumber}`);
            return {
                member_id: member.memberId,
                import_batch_id: importBatchId,
                change_source: 'import',
                field_name: action.fieldName,
                old_value: action.previousValue,
                new_value: action.newValue,
            };
        });
        if (historyRows.length > 0) {
            const { error: historyError } = await supabase
                .from('member_change_history')
                .insert(historyRows);
            if (historyError)
                throw new Error(`Failed to insert import history: ${historyError.message}`);
            historyRowCount = historyRows.length;
        }
        if (sensitiveRows.length > 0) {
            const { error: sensitiveError } = await supabase
                .from('member_sensitive_details')
                .upsert(sensitiveRows, { onConflict: 'member_id' });
            if (sensitiveError) {
                throw new Error(`Failed to upsert sensitive details: ${sensitiveError.message}`);
            }
        }
        const { error: finalizeBatchError } = await supabase
            .from('import_batches')
            .update({
            status: 'completed',
            created_count: membersToCreate.length,
            updated_count: membersToUpdate.length,
            inactive_count: inactiveCount,
        })
            .eq('id', importBatchId);
        if (finalizeBatchError) {
            throw new Error(`Failed to finalize import batch ${importBatchId}: ${finalizeBatchError.message}`);
        }
        return {
            mode: 'apply',
            importBatchId,
            processedCount,
            createdCount: membersToCreate.length,
            updatedCount: membersToUpdate.length,
            inactiveCount,
            snapshotCount: snapshotRows.length,
            historyRowCount,
            sensitiveDetailUpdateCount: sensitiveRows.length,
            warningCount: 0,
            errorCount: 0,
            warnings: [],
            errors: [],
        };
    }
    catch (cause) {
        try {
            const { data: failedBatch, error: failureError } = await supabase
                .from('import_batches')
                .update({ status: 'failed' })
                .eq('id', importBatchId)
                .select('id')
                .maybeSingle();
            if (failureError || !failedBatch) {
                console.error(`Could not mark import batch ${importBatchId} as failed: ${failureError?.message ?? 'batch not found'}`);
            }
        }
        catch (failureError) {
            console.error(`Could not mark import batch ${importBatchId} as failed:`, failureError);
        }
        throw cause;
    }
}
