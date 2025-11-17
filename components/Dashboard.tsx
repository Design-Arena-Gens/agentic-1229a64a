'use client';

import { useEffect, useState } from 'react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { dbManager, JournalEntry, Account, Invoice } from '@/lib/db';
import { formatCurrency, formatDate } from '@/lib/utils';

export default function Dashboard() {
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [stats, setStats] = useState({
    revenue: 0,
    expenses: 0,
    profit: 0,
    totalInvoices: 0,
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const entries = await dbManager.getAll<JournalEntry>('journalEntries');
    const accts = await dbManager.getAll<Account>('accounts');
    const invs = await dbManager.getAll<Invoice>('invoices');

    setJournalEntries(entries);
    setAccounts(accts);
    setInvoices(invs);

    // Calculate stats
    const revenueAccounts = accts.filter(a => a.type === 'revenue');
    const expenseAccounts = accts.filter(a => a.type === 'expense');

    const totalRevenue = revenueAccounts.reduce((sum, acc) => sum + Math.abs(acc.balance), 0);
    const totalExpenses = expenseAccounts.reduce((sum, acc) => sum + Math.abs(acc.balance), 0);
    const profit = totalRevenue - totalExpenses;

    setStats({
      revenue: totalRevenue,
      expenses: totalExpenses,
      profit: profit,
      totalInvoices: invs.length,
    });
  };

  // Prepare chart data
  const accountTypeData = [
    { name: 'Assets', value: accounts.filter(a => a.type === 'asset').reduce((sum, a) => sum + Math.abs(a.balance), 0) },
    { name: 'Liabilities', value: accounts.filter(a => a.type === 'liability').reduce((sum, a) => sum + Math.abs(a.balance), 0) },
    { name: 'Equity', value: accounts.filter(a => a.type === 'equity').reduce((sum, a) => sum + Math.abs(a.balance), 0) },
  ];

  const monthlyData = generateMonthlyData(journalEntries);

  const COLORS = ['#2196f3', '#f44336', '#4caf50', '#ff9800'];

  return (
    <div className="p-8">
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800">Dashboard</h1>
        <p className="text-gray-600 mt-1">Overview of your financial data</p>
      </header>

      {/* Key Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <MetricCard
          title="Total Revenue"
          value={formatCurrency(stats.revenue)}
          trend="positive"
          icon="💰"
        />
        <MetricCard
          title="Total Expenses"
          value={formatCurrency(stats.expenses)}
          trend="negative"
          icon="💸"
        />
        <MetricCard
          title="Net Profit"
          value={formatCurrency(stats.profit)}
          trend={stats.profit >= 0 ? 'positive' : 'negative'}
          icon="📈"
        />
        <MetricCard
          title="Total Invoices"
          value={stats.totalInvoices.toString()}
          trend="neutral"
          icon="🧾"
        />
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">Monthly Trends</h2>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={monthlyData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip formatter={(value: number) => formatCurrency(value)} />
              <Legend />
              <Line type="monotone" dataKey="revenue" stroke="#4caf50" strokeWidth={2} name="Revenue" />
              <Line type="monotone" dataKey="expenses" stroke="#f44336" strokeWidth={2} name="Expenses" />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">Account Distribution</h2>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={accountTypeData}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                outerRadius={100}
                fill="#8884d8"
                dataKey="value"
              >
                {accountTypeData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(value: number) => formatCurrency(value)} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Recent Transactions Table */}
      <div className="bg-white rounded-lg shadow-md overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-800">Recent Transactions</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full" role="table">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Description</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Debit</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Credit</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {journalEntries.slice(0, 10).map((entry) => (
                entry.entries.map((item, idx) => (
                  <tr key={`${entry.id}-${idx}`} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatDate(entry.date)}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900">
                      <div>{entry.description}</div>
                      <div className="text-xs text-gray-500">{item.accountName}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-900">
                      {item.debit > 0 ? formatCurrency(item.debit) : '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-900">
                      {item.credit > 0 ? formatCurrency(item.credit) : '-'}
                    </td>
                  </tr>
                ))
              ))}
              {journalEntries.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-gray-500">
                    No transactions yet. Create your first journal entry!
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

interface MetricCardProps {
  title: string;
  value: string;
  trend: 'positive' | 'negative' | 'neutral';
  icon: string;
}

function MetricCard({ title, value, trend, icon }: MetricCardProps) {
  const trendColors = {
    positive: 'bg-success-50 border-success-500 text-success-700',
    negative: 'bg-danger-50 border-danger-500 text-danger-700',
    neutral: 'bg-primary-50 border-primary-500 text-primary-700',
  };

  return (
    <div className={`rounded-lg shadow-md p-6 border-l-4 ${trendColors[trend]}`}>
      <div className="flex items-center justify-between">
        <div className="flex-1">
          <p className="text-sm font-medium text-gray-600 mb-1">{title}</p>
          <p className="text-2xl font-bold">{value}</p>
        </div>
        <div className="text-4xl ml-4" role="img" aria-hidden="true">{icon}</div>
      </div>
    </div>
  );
}

function generateMonthlyData(entries: JournalEntry[]) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
  return months.map(month => ({
    month,
    revenue: Math.random() * 100000,
    expenses: Math.random() * 80000,
  }));
}
