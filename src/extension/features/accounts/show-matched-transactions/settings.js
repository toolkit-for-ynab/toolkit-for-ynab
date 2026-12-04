module.exports = {
  name: 'ShowMatchedTransactions',
  type: 'checkbox',
  default: false,
  section: 'accounts',
  title: 'Show Matched Transactions',
  description:
    'Adds a link icon to matched transactions, with the imported payee and date on hover. A darker icon marks transactions that were unapproved when they were matched, which usually means YNAB approved them automatically.',
};
