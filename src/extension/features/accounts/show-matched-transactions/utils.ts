import type { YNABTransaction } from 'toolkit/types/ynab/data/transaction';
import type { DateWithoutTime } from 'toolkit/types/ynab/window/ynab-utilities';

export interface MatchInfo {
  // The name YNAB shows as "Imported as ...", not the bank's raw text.
  importedAs: string | null;
  importedDate: DateWithoutTime | null;
  unapprovedBeforeMatch: boolean;
}

interface MatchSnapshot {
  accepted?: unknown;
  amount?: unknown;
  matchedImportedTransactionId?: unknown;
  source?: unknown;
}

// The bank side of a match stores a JSON snapshot of the register transaction, as it was before
// the match, in `importedPayee`. This is undocumented, so anything unexpected is ignored.
function getSnapshot(bankRecord: YNABTransaction | null | undefined): MatchSnapshot | null {
  if (typeof bankRecord?.importedPayee !== 'string') {
    return null;
  }

  try {
    return JSON.parse(bankRecord.importedPayee);
  } catch (_error) {
    return null;
  }
}

// YNAB only matches equal amounts automatically, so different amounts mean it was done by hand.
function wasMatchedByHand(bankRecord: YNABTransaction, snapshot: MatchSnapshot) {
  return (
    typeof snapshot.amount === 'number' &&
    typeof bankRecord.amount === 'number' &&
    snapshot.amount !== bankRecord.amount
  );
}

function wasUnapprovedBeforeMatch(
  bankRecord: YNABTransaction | null | undefined,
  findTransaction: (id: string) => YNABTransaction | null | undefined,
): boolean {
  const snapshot = getSnapshot(bankRecord);
  if (!bankRecord || !snapshot || wasMatchedByHand(bankRecord, snapshot)) {
    return false;
  }

  if (snapshot.accepted === false) {
    return true;
  }

  // After an earlier pending match, only the pending record's snapshot shows the state before it.
  if (
    snapshot.accepted !== true ||
    snapshot.source !== 'ImportedPending' ||
    typeof snapshot.matchedImportedTransactionId !== 'string'
  ) {
    return false;
  }

  const pending = findTransaction(snapshot.matchedImportedTransactionId);
  return !!pending && !pending.isTombstone && wasUnapprovedBeforeMatch(pending, () => null);
}

export function getMatchInfo(
  transaction: YNABTransaction | null | undefined,
  findTransaction: (id: string) => YNABTransaction | null | undefined,
): MatchInfo | null {
  if (!transaction?.matchedTransactionId) {
    return null;
  }

  const bankImport =
    transaction.matchedTransaction || findTransaction(transaction.matchedTransactionId);

  return {
    importedAs: transaction.importedPayee || null,
    importedDate: transaction.importedDate || null,
    // Usually means YNAB approved it, but approving it yourself afterwards looks the same.
    unapprovedBeforeMatch:
      transaction.accepted === true && wasUnapprovedBeforeMatch(bankImport, findTransaction),
  };
}
