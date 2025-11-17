'use client';

import { useEffect, useState } from 'react';
import { dbManager, JournalEntry, Account } from '@/lib/db';
import { generateId, formatCurrency, formatDate } from '@/lib/utils';

export default function Journal() {
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [showEntryForm, setShowEntryForm] = useState(false);
  const [showAccountForm, setShowAccountForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<'date' | 'description'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Form states
  const [entryForm, setEntryForm] = useState({
    date: new Date().toISOString().split('T')[0],
    description: '',
    entries: [
      { accountId: '', accountName: '', debit: 0, credit: 0 },
      { accountId: '', accountName: '', debit: 0, credit: 0 },
    ],
  });

  const [accountForm, setAccountForm] = useState({
    name: '',
    type: 'asset' as Account['type'],
  });

  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const entries = await dbManager.getAll<JournalEntry>('journalEntries');
    const accts = await dbManager.getAll<Account>('accounts');
    setJournalEntries(entries);
    setAccounts(accts);
  };

  const handleAddEntry = () => {
    setEntryForm({
      ...entryForm,
      entries: [...entryForm.entries, { accountId: '', accountName: '', debit: 0, credit: 0 }],
    });
  };

  const handleRemoveEntry = (index: number) => {
    if (entryForm.entries.length > 2) {
      const newEntries = [...entryForm.entries];
      newEntries.splice(index, 1);
      setEntryForm({ ...entryForm, entries: newEntries });
    }
  };

  const handleAccountSelect = (index: number, accountId: string) => {
    const account = accounts.find(a => a.id === accountId);
    if (account) {
      const newEntries = [...entryForm.entries];
      newEntries[index] = { ...newEntries[index], accountId, accountName: account.name };
      setEntryForm({ ...entryForm, entries: newEntries });
    }
  };

  const validateEntry = (): boolean => {
    const newErrors: string[] = [];

    if (!entryForm.description.trim()) {
      newErrors.push('Description is required');
    }

    const totalDebit = entryForm.entries.reduce((sum, e) => sum + (e.debit || 0), 0);
    const totalCredit = entryForm.entries.reduce((sum, e) => sum + (e.credit || 0), 0);

    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      newErrors.push(`Entry is not balanced. Debit: ${formatCurrency(totalDebit)}, Credit: ${formatCurrency(totalCredit)}`);
    }

    entryForm.entries.forEach((entry, idx) => {
      if (!entry.accountId) {
        newErrors.push(`Entry ${idx + 1}: Account is required`);
      }
      if (entry.debit === 0 && entry.credit === 0) {
        newErrors.push(`Entry ${idx + 1}: Amount is required`);
      }
      if (entry.debit > 0 && entry.credit > 0) {
        newErrors.push(`Entry ${idx + 1}: Cannot have both debit and credit`);
      }
    });

    setErrors(newErrors);
    return newErrors.length === 0;
  };

  const handleSubmitEntry = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateEntry()) return;

    const newEntry: JournalEntry = {
      id: generateId(),
      date: entryForm.date,
      description: entryForm.description,
      entries: entryForm.entries.filter(e => e.accountId),
      createdAt: new Date().toISOString(),
    };

    await dbManager.add('journalEntries', newEntry);

    // Update account balances
    for (const entry of newEntry.entries) {
      const account = accounts.find(a => a.id === entry.accountId);
      if (account) {
        const netChange = entry.debit - entry.credit;
        account.balance += netChange;
        await dbManager.put('accounts', account);
      }
    }

    setEntryForm({
      date: new Date().toISOString().split('T')[0],
      description: '',
      entries: [
        { accountId: '', accountName: '', debit: 0, credit: 0 },
        { accountId: '', accountName: '', debit: 0, credit: 0 },
      ],
    });
    setShowEntryForm(false);
    setErrors([]);
    loadData();
  };

  const handleSubmitAccount = async (e: React.FormEvent) => {
    e.preventDefault();

    const newAccount: Account = {
      id: generateId(),
      name: accountForm.name,
      type: accountForm.type,
      balance: 0,
      createdAt: new Date().toISOString(),
    };

    await dbManager.add('accounts', newAccount);
    setAccountForm({ name: '', type: 'asset' });
    setShowAccountForm(false);
    loadData();
  };

  const handleDeleteAccount = async (id: string) => {
    if (confirm('Are you sure you want to delete this account?')) {
      await dbManager.delete('accounts', id);
      loadData();
    }
  };

  const filteredEntries = journalEntries
    .filter(entry =>
      entry.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      entry.entries.some(e => e.accountName.toLowerCase().includes(searchTerm.toLowerCase()))
    )
    .sort((a, b) => {
      const order = sortOrder === 'asc' ? 1 : -1;
      if (sortField === 'date') {
        return order * (new Date(a.date).getTime() - new Date(b.date).getTime());
      }
      return order * a.description.localeCompare(b.description);
    });

  return (
    <div className="p-8">
      <header className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-800">Journal</h1>
          <p className="text-gray-600 mt-1">Manage journal entries and accounts</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setShowAccountForm(true)}
            className="px-4 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors"
          >
            + Add Account
          </button>
          <button
            onClick={() => setShowEntryForm(true)}
            className="px-4 py-2 bg-success-500 text-white rounded-lg hover:bg-success-700 transition-colors"
          >
            + New Entry
          </button>
        </div>
      </header>

      {/* Account Form Modal */}
      {showAccountForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-8 max-w-md w-full mx-4">
            <h2 className="text-2xl font-bold mb-6">Add New Account</h2>
            <form onSubmit={handleSubmitAccount}>
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">Account Name</label>
                <input
                  type="text"
                  value={accountForm.name}
                  onChange={(e) => setAccountForm({ ...accountForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  required
                />
              </div>
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">Account Type</label>
                <select
                  value={accountForm.type}
                  onChange={(e) => setAccountForm({ ...accountForm, type: e.target.value as Account['type'] })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="asset">Asset</option>
                  <option value="liability">Liability</option>
                  <option value="equity">Equity</option>
                  <option value="revenue">Revenue</option>
                  <option value="expense">Expense</option>
                </select>
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowAccountForm(false)}
                  className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600"
                >
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Entry Form Modal */}
      {showEntryForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 overflow-y-auto">
          <div className="bg-white rounded-lg p-8 max-w-4xl w-full mx-4 my-8">
            <h2 className="text-2xl font-bold mb-6">New Journal Entry</h2>

            {errors.length > 0 && (
              <div className="mb-4 p-4 bg-danger-50 border border-danger-200 rounded-lg">
                <ul className="list-disc list-inside text-danger-700">
                  {errors.map((error, idx) => (
                    <li key={idx}>{error}</li>
                  ))}
                </ul>
              </div>
            )}

            <form onSubmit={handleSubmitEntry}>
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Date</label>
                  <input
                    type="date"
                    value={entryForm.date}
                    onChange={(e) => setEntryForm({ ...entryForm, date: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
                  <input
                    type="text"
                    value={entryForm.description}
                    onChange={(e) => setEntryForm({ ...entryForm, description: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                    required
                  />
                </div>
              </div>

              <div className="mb-4">
                <h3 className="font-semibold mb-2">Entry Lines</h3>
                <div className="space-y-3">
                  {entryForm.entries.map((entry, index) => (
                    <div key={index} className="flex gap-2 items-start">
                      <div className="flex-1">
                        <select
                          value={entry.accountId}
                          onChange={(e) => handleAccountSelect(index, e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                          required
                        >
                          <option value="">Select Account</option>
                          {accounts.map(acc => (
                            <option key={acc.id} value={acc.id}>
                              {acc.name} ({acc.type})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="w-32">
                        <input
                          type="number"
                          step="0.01"
                          value={entry.debit || ''}
                          onChange={(e) => {
                            const newEntries = [...entryForm.entries];
                            newEntries[index] = { ...newEntries[index], debit: parseFloat(e.target.value) || 0, credit: 0 };
                            setEntryForm({ ...entryForm, entries: newEntries });
                          }}
                          placeholder="Debit"
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                        />
                      </div>
                      <div className="w-32">
                        <input
                          type="number"
                          step="0.01"
                          value={entry.credit || ''}
                          onChange={(e) => {
                            const newEntries = [...entryForm.entries];
                            newEntries[index] = { ...newEntries[index], credit: parseFloat(e.target.value) || 0, debit: 0 };
                            setEntryForm({ ...entryForm, entries: newEntries });
                          }}
                          placeholder="Credit"
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                        />
                      </div>
                      {entryForm.entries.length > 2 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveEntry(index)}
                          className="px-3 py-2 text-danger-500 hover:bg-danger-50 rounded-lg"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleAddEntry}
                  className="mt-3 px-4 py-2 text-primary-600 hover:bg-primary-50 rounded-lg border border-primary-300"
                >
                  + Add Line
                </button>
              </div>

              <div className="mb-4 p-4 bg-gray-50 rounded-lg">
                <div className="flex justify-between text-sm">
                  <span>Total Debit: {formatCurrency(entryForm.entries.reduce((sum, e) => sum + (e.debit || 0), 0))}</span>
                  <span>Total Credit: {formatCurrency(entryForm.entries.reduce((sum, e) => sum + (e.credit || 0), 0))}</span>
                </div>
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowEntryForm(false);
                    setErrors([]);
                  }}
                  className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-success-500 text-white rounded-lg hover:bg-success-700"
                >
                  Save Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Filters and Search */}
      <div className="bg-white rounded-lg shadow-md p-4 mb-6">
        <div className="flex flex-wrap gap-4">
          <input
            type="text"
            placeholder="Search entries..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="flex-1 min-w-64 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
          <select
            value={sortField}
            onChange={(e) => setSortField(e.target.value as 'date' | 'description')}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            <option value="date">Sort by Date</option>
            <option value="description">Sort by Description</option>
          </select>
          <button
            onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            {sortOrder === 'asc' ? '↑' : '↓'}
          </button>
        </div>
      </div>

      {/* Accounts List */}
      <div className="bg-white rounded-lg shadow-md overflow-hidden mb-6">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-800">Chart of Accounts</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Account Name</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Balance</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {accounts.map(account => (
                <tr key={account.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 text-sm font-medium text-gray-900">{account.name}</td>
                  <td className="px-6 py-4 text-sm text-gray-500 capitalize">{account.type}</td>
                  <td className="px-6 py-4 text-sm text-right text-gray-900">{formatCurrency(account.balance)}</td>
                  <td className="px-6 py-4 text-sm text-right">
                    <button
                      onClick={() => handleDeleteAccount(account.id)}
                      className="text-danger-500 hover:text-danger-700"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {accounts.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-gray-500">
                    No accounts yet. Create your first account!
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Journal Entries Table */}
      <div className="bg-white rounded-lg shadow-md overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-800">Journal Entries</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Account</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Debit</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Credit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredEntries.map(entry => (
                entry.entries.map((item, idx) => (
                  <tr key={`${entry.id}-${idx}`} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatDate(entry.date)}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900">{entry.description}</td>
                    <td className="px-6 py-4 text-sm text-gray-900">{item.accountName}</td>
                    <td className="px-6 py-4 text-sm text-right text-gray-900">
                      {item.debit > 0 ? formatCurrency(item.debit) : '-'}
                    </td>
                    <td className="px-6 py-4 text-sm text-right text-gray-900">
                      {item.credit > 0 ? formatCurrency(item.credit) : '-'}
                    </td>
                  </tr>
                ))
              ))}
              {filteredEntries.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                    No journal entries found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
