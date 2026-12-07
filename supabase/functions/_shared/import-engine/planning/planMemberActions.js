export function planMemberActions(importPlan, existingMemberLookup) {
    const toCreate = [];
    const toUpdate = [];
    const toInactivate = [];
    const activeState = new Map();
    for (const [employeeNumber, member] of existingMemberLookup) {
        activeState.set(employeeNumber, member.isActive);
    }
    for (const row of importPlan.activeCandidates) {
        const employeeNumber = row.employeeNumber;
        if (!employeeNumber) {
            continue;
        }
        const existingMember = existingMemberLookup.get(employeeNumber);
        if (!existingMember) {
            toCreate.push({
                type: 'create',
                employeeNumber,
                row,
            });
            activeState.set(employeeNumber, true);
            continue;
        }
        toUpdate.push({
            type: 'update',
            employeeNumber,
            existingMember,
            row,
        });
        activeState.set(employeeNumber, true);
    }
    for (const row of importPlan.leaverCandidates) {
        const employeeNumber = row.employeeNumber;
        if (!employeeNumber) {
            continue;
        }
        const existingMember = existingMemberLookup.get(employeeNumber);
        if (!activeState.has(employeeNumber)) {
            continue;
        }
        toInactivate.push({
            type: 'inactivate',
            employeeNumber,
            existingMember: existingMember ?? null,
            wasActive: activeState.get(employeeNumber) ?? false,
            row,
            reason: 'leaver',
        });
        activeState.set(employeeNumber, false);
    }
    for (const row of importPlan.promotionCandidates) {
        const employeeNumber = row.employeeNumber;
        if (!employeeNumber) {
            continue;
        }
        const existingMember = existingMemberLookup.get(employeeNumber);
        if (!activeState.has(employeeNumber)) {
            continue;
        }
        toInactivate.push({
            type: 'inactivate',
            employeeNumber,
            existingMember: existingMember ?? null,
            wasActive: activeState.get(employeeNumber) ?? false,
            row,
            reason: 'promotion',
        });
        activeState.set(employeeNumber, false);
    }
    return {
        toCreate,
        toUpdate,
        toInactivate,
        summary: {
            toCreateCount: toCreate.length,
            toUpdateCount: toUpdate.length,
            toInactivateCount: toInactivate.length,
            totalActionCount: toCreate.length + toUpdate.length + toInactivate.length,
        },
    };
}
