import { getMatchInfo } from './utils';

const SNAPSHOT = {
  payeeId: 'payee-1',
  subCategoryId: 'category-1',
  importedPayee: 'Funds Transfer',
  accountId: 'account-1',
  amount: -10000,
  cleared: 'Uncleared',
  source: 'Scheduler',
  importedSource: 'Imported',
  accepted: false,
};

// Shaped like the records YNAB keeps for a match.
function buildPair({ register = {}, bankImport = {} } = {}): any {
  const bank = {
    entityId: 'import-1',
    accepted: false,
    amount: -10000,
    cleared: 'Cleared',
    importedDate: '2026-01-15',
    importedPayee: JSON.stringify(SNAPSHOT),
    matchedTransactionId: 'register-1',
    originalImportedPayee: 'MOBILE BANKING TRANSFER TO EXAMPLE PERSON',
    source: 'matched_import',
    ...bankImport,
  };
  return {
    bank,
    transaction: {
      entityId: 'register-1',
      accepted: true,
      amount: -10000,
      cleared: 'Cleared',
      importedDate: '2026-01-15',
      importedPayee: 'Funds Transfer',
      matchedTransaction: bank,
      matchedTransactionId: 'import-1',
      originalImportedPayee: 'MOBILE BANKING TRANSFER TO EXAMPLE PERSON',
      source: 'Imported',
      ...register,
    },
  };
}

const notFound = () => undefined;

describe('getMatchInfo', () => {
  it('describes a match that was unapproved beforehand', () => {
    const { transaction } = buildPair();

    expect(getMatchInfo(transaction, notFound)).toEqual({
      importedAs: 'Funds Transfer',
      importedDate: '2026-01-15',
      unapprovedBeforeMatch: true,
    });
  });

  it('ignores ordinary imports, which also have the Imported source', () => {
    const { transaction } = buildPair({
      register: { matchedTransaction: null, matchedTransactionId: null },
    });

    expect(getMatchInfo(transaction, notFound)).toBeNull();
  });

  it('ignores rows whose transaction cannot be found', () => {
    expect(getMatchInfo(undefined, notFound)).toBeNull();
  });

  it('does not flag a match that was approved beforehand', () => {
    const { transaction } = buildPair({
      bankImport: { importedPayee: JSON.stringify({ ...SNAPSHOT, accepted: true }) },
    });

    expect(getMatchInfo(transaction, notFound)?.unapprovedBeforeMatch).toBe(false);
  });

  it('does not flag a match that is still unapproved', () => {
    const { transaction } = buildPair({ register: { accepted: false } });

    expect(getMatchInfo(transaction, notFound)?.unapprovedBeforeMatch).toBe(false);
  });

  it('looks up the bank import by id when the relationship is missing', () => {
    const { transaction, bank } = buildPair({ register: { matchedTransaction: null } });
    const find = (id: string) => (id === 'import-1' ? bank : undefined);

    expect(getMatchInfo(transaction, find)?.unapprovedBeforeMatch).toBe(true);
  });

  it.each([
    ['plain payee text', 'Funds Transfer'],
    ['truncated JSON', '{"accepted":false'],
    ['JSON null', 'null'],
    ['a snapshot without an approval state', '{"source":"Scheduler"}'],
    ['a non-boolean approval state', '{"accepted":0}'],
    ['no value', null],
    ['an object', { name: 'Funds Transfer' }],
  ])('still reports the match when the snapshot is %s', (_description, importedPayee) => {
    const { transaction } = buildPair({ bankImport: { importedPayee } });

    expect(getMatchInfo(transaction, notFound)).toEqual({
      importedAs: 'Funds Transfer',
      importedDate: '2026-01-15',
      unapprovedBeforeMatch: false,
    });
  });

  it('still reports the match when the bank import cannot be found', () => {
    const { transaction } = buildPair({ register: { matchedTransaction: null } });

    expect(getMatchInfo(transaction, notFound)?.unapprovedBeforeMatch).toBe(false);
  });

  it('does not flag a match whose amounts differ, since YNAB only matches equal amounts', () => {
    const { transaction } = buildPair({
      bankImport: {
        amount: -10500,
        importedPayee: JSON.stringify({ ...SNAPSHOT, amount: -10000 }),
      },
    });

    expect(getMatchInfo(transaction, notFound)?.unapprovedBeforeMatch).toBe(false);
  });

  describe('when a pending match came before the final import', () => {
    // The final snapshot is taken after the pending match, so it shows the pending match's result.
    const FINAL_SNAPSHOT = {
      ...SNAPSHOT,
      accepted: true,
      source: 'ImportedPending',
      matchedImportedTransactionId: 'pending-1',
    };

    function buildPending(overrides = {}): any {
      return {
        entityId: 'pending-1',
        amount: -10000,
        importedPayee: JSON.stringify({ ...SNAPSHOT, importedSource: 'Pending' }),
        isTombstone: false,
        matchedTransactionId: 'register-1',
        source: 'matched_pending',
        ...overrides,
      };
    }

    function isFlagged(pending: any, finalSnapshot = {}, bankImport = {}) {
      const { transaction } = buildPair({
        bankImport: {
          importedPayee: JSON.stringify({ ...FINAL_SNAPSHOT, ...finalSnapshot }),
          ...bankImport,
        },
      });
      const find = (id: string) => (id === 'pending-1' ? pending : undefined);
      return getMatchInfo(transaction, find)?.unapprovedBeforeMatch;
    }

    it('flags it if it was unapproved before the pending match', () => {
      expect(isFlagged(buildPending())).toBe(true);
    });

    it('does not flag it if it was approved before the pending match', () => {
      const importedPayee = JSON.stringify({ ...SNAPSHOT, accepted: true });
      expect(isFlagged(buildPending({ importedPayee }))).toBe(false);
    });

    it('does not flag it if the pending amounts differ', () => {
      expect(isFlagged(buildPending({ amount: -10500 }))).toBe(false);
    });

    it('does not flag it if the final amounts differ', () => {
      expect(isFlagged(buildPending(), {}, { amount: -10500 })).toBe(false);
    });

    it('ignores a deleted pending record', () => {
      expect(isFlagged(buildPending({ isTombstone: true }))).toBe(false);
    });

    it('ignores the pending record if it was approved outside a pending match', () => {
      expect(isFlagged(buildPending(), { source: 'Scheduler' })).toBe(false);
    });

    it('does not flag it if the pending record is missing', () => {
      expect(isFlagged(undefined)).toBe(false);
    });

    it('does not flag it if the snapshot does not name the pending record', () => {
      expect(isFlagged(buildPending(), { matchedImportedTransactionId: undefined })).toBe(false);
    });
  });

  it("never shows the bank's raw text, which YNAB only shows in payee management", () => {
    const { transaction } = buildPair({ register: { importedPayee: null } });

    expect(getMatchInfo(transaction, notFound)?.importedAs).toBeNull();
  });

  it('reports missing details as null', () => {
    const { transaction } = buildPair({
      register: { importedDate: null, importedPayee: null, originalImportedPayee: null },
    });

    expect(getMatchInfo(transaction, notFound)).toMatchObject({
      importedAs: null,
      importedDate: null,
    });
  });
});
