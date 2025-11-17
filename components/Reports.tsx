'use client';

import { useEffect, useState } from 'react';
import { dbManager, Account, JournalEntry } from '@/lib/db';
import { formatCurrency, formatDate } from '@/lib/utils';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

type ReportType = 'profit-loss' | 'balance-sheet' | 'trial-balance' | 'ledger';

export default function Reports() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [reportType, setReportType] = useState<ReportType>('profit-loss');
  const [dateRange, setDateRange] = useState({
    startDate: new Date(new Date().getFullYear(), 0, 1).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0],
  });
  const [selectedAccount, setSelectedAccount] = useState<string>('');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const accountsData = await dbManager.getAll<Account>('accounts');
    const entriesData = await dbManager.getAll<JournalEntry>('journalEntries');
    setAccounts(accountsData);
    setJournalEntries(entriesData);
  };

  const filterEntriesByDate = (entries: JournalEntry[]) => {
    return entries.filter(entry => {
      const entryDate = new Date(entry.date);
      const start = new Date(dateRange.startDate);
      const end = new Date(dateRange.endDate);
      return entryDate >= start && entryDate <= end;
    });
  };

  const generateProfitLoss = () => {
    const filteredEntries = filterEntriesByDate(journalEntries);

    const revenueAccounts = accounts.filter(a => a.type === 'revenue');
    const expenseAccounts = accounts.filter(a => a.type === 'expense');

    const totalRevenue = revenueAccounts.reduce((sum, acc) => sum + Math.abs(acc.balance), 0);
    const totalExpenses = expenseAccounts.reduce((sum, acc) => sum + Math.abs(acc.balance), 0);
    const netProfit = totalRevenue - totalExpenses;

    return { revenueAccounts, expenseAccounts, totalRevenue, totalExpenses, netProfit };
  };

  const generateBalanceSheet = () => {
    const assetAccounts = accounts.filter(a => a.type === 'asset');
    const liabilityAccounts = accounts.filter(a => a.type === 'liability');
    const equityAccounts = accounts.filter(a => a.type === 'equity');

    const totalAssets = assetAccounts.reduce((sum, acc) => sum + Math.abs(acc.balance), 0);
    const totalLiabilities = liabilityAccounts.reduce((sum, acc) => sum + Math.abs(acc.balance), 0);
    const totalEquity = equityAccounts.reduce((sum, acc) => sum + Math.abs(acc.balance), 0);

    return { assetAccounts, liabilityAccounts, equityAccounts, totalAssets, totalLiabilities, totalEquity };
  };

  const generateTrialBalance = () => {
    const accountBalances = accounts.map(acc => ({
      name: acc.name,
      type: acc.type,
      debit: acc.balance > 0 ? acc.balance : 0,
      credit: acc.balance < 0 ? Math.abs(acc.balance) : 0,
    }));

    const totalDebit = accountBalances.reduce((sum, acc) => sum + acc.debit, 0);
    const totalCredit = accountBalances.reduce((sum, acc) => sum + acc.credit, 0);

    return { accountBalances, totalDebit, totalCredit };
  };

  const generateLedger = (accountId: string) => {
    const account = accounts.find(a => a.id === accountId);
    if (!account) return null;

    const filteredEntries = filterEntriesByDate(journalEntries);
    const transactions = filteredEntries.flatMap(entry =>
      entry.entries
        .filter(e => e.accountId === accountId)
        .map(e => ({
          date: entry.date,
          description: entry.description,
          debit: e.debit,
          credit: e.credit,
        }))
    );

    return { account, transactions };
  };

  const downloadPDF = () => {
    const doc = new jsPDF();

    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text('YOUREKA by QUAZENTA', 105, 20, { align: 'center' });

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Period: ${formatDate(dateRange.startDate)} to ${formatDate(dateRange.endDate)}`, 105, 28, { align: 'center' });

    let startY = 40;

    if (reportType === 'profit-loss') {
      const data = generateProfitLoss();
      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.text('Profit & Loss Statement', 105, startY, { align: 'center' });

      const tableData = [
        ...data.revenueAccounts.map(acc => [acc.name, formatCurrency(Math.abs(acc.balance)), '']),
        ['Total Revenue', '', formatCurrency(data.totalRevenue)],
        ['', '', ''],
        ...data.expenseAccounts.map(acc => [acc.name, '', formatCurrency(Math.abs(acc.balance))]),
        ['Total Expenses', '', formatCurrency(data.totalExpenses)],
        ['', '', ''],
        ['Net Profit', '', formatCurrency(data.netProfit)],
      ];

      doc.autoTable({
        startY: startY + 10,
        head: [['Particulars', 'Revenue', 'Expenses']],
        body: tableData,
        theme: 'striped',
        headStyles: { fillColor: [33, 150, 243] },
      });
    } else if (reportType === 'balance-sheet') {
      const data = generateBalanceSheet();
      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.text('Balance Sheet', 105, startY, { align: 'center' });

      const tableData = [
        ...data.assetAccounts.map(acc => [acc.name, formatCurrency(Math.abs(acc.balance)), '']),
        ['Total Assets', formatCurrency(data.totalAssets), ''],
        ['', '', ''],
        ...data.liabilityAccounts.map(acc => [acc.name, '', formatCurrency(Math.abs(acc.balance))]),
        ...data.equityAccounts.map(acc => [acc.name, '', formatCurrency(Math.abs(acc.balance))]),
        ['Total Liabilities & Equity', '', formatCurrency(data.totalLiabilities + data.totalEquity)],
      ];

      doc.autoTable({
        startY: startY + 10,
        head: [['Particulars', 'Assets', 'Liabilities & Equity']],
        body: tableData,
        theme: 'striped',
        headStyles: { fillColor: [33, 150, 243] },
      });
    } else if (reportType === 'trial-balance') {
      const data = generateTrialBalance();
      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.text('Trial Balance', 105, startY, { align: 'center' });

      const tableData = [
        ...data.accountBalances.map(acc => [
          acc.name,
          acc.type,
          acc.debit > 0 ? formatCurrency(acc.debit) : '-',
          acc.credit > 0 ? formatCurrency(acc.credit) : '-',
        ]),
        ['Total', '', formatCurrency(data.totalDebit), formatCurrency(data.totalCredit)],
      ];

      doc.autoTable({
        startY: startY + 10,
        head: [['Account Name', 'Type', 'Debit', 'Credit']],
        body: tableData,
        theme: 'striped',
        headStyles: { fillColor: [33, 150, 243] },
      });
    } else if (reportType === 'ledger' && selectedAccount) {
      const data = generateLedger(selectedAccount);
      if (data) {
        doc.setFontSize(16);
        doc.setFont('helvetica', 'bold');
        doc.text(`Ledger - ${data.account.name}`, 105, startY, { align: 'center' });

        const tableData = data.transactions.map(t => [
          formatDate(t.date),
          t.description,
          t.debit > 0 ? formatCurrency(t.debit) : '-',
          t.credit > 0 ? formatCurrency(t.credit) : '-',
        ]);

        doc.autoTable({
          startY: startY + 10,
          head: [['Date', 'Description', 'Debit', 'Credit']],
          body: tableData,
          theme: 'striped',
          headStyles: { fillColor: [33, 150, 243] },
        });

        const finalY = (doc as any).lastAutoTable.finalY || startY + 10;
        doc.setFont('helvetica', 'bold');
        doc.text(`Closing Balance: ${formatCurrency(data.account.balance)}`, 14, finalY + 10);
      }
    }

    doc.save(`${reportType}-${dateRange.startDate}-to-${dateRange.endDate}.pdf`);
  };

  const downloadCSV = () => {
    let csvContent = '';

    if (reportType === 'profit-loss') {
      const data = generateProfitLoss();
      csvContent = 'Account,Amount\n';
      csvContent += 'REVENUE\n';
      data.revenueAccounts.forEach(acc => {
        csvContent += `${acc.name},${Math.abs(acc.balance)}\n`;
      });
      csvContent += `Total Revenue,${data.totalRevenue}\n\n`;
      csvContent += 'EXPENSES\n';
      data.expenseAccounts.forEach(acc => {
        csvContent += `${acc.name},${Math.abs(acc.balance)}\n`;
      });
      csvContent += `Total Expenses,${data.totalExpenses}\n\n`;
      csvContent += `Net Profit,${data.netProfit}\n`;
    } else if (reportType === 'balance-sheet') {
      const data = generateBalanceSheet();
      csvContent = 'Account,Amount\n';
      csvContent += 'ASSETS\n';
      data.assetAccounts.forEach(acc => {
        csvContent += `${acc.name},${Math.abs(acc.balance)}\n`;
      });
      csvContent += `Total Assets,${data.totalAssets}\n\n`;
      csvContent += 'LIABILITIES\n';
      data.liabilityAccounts.forEach(acc => {
        csvContent += `${acc.name},${Math.abs(acc.balance)}\n`;
      });
      csvContent += 'EQUITY\n';
      data.equityAccounts.forEach(acc => {
        csvContent += `${acc.name},${Math.abs(acc.balance)}\n`;
      });
      csvContent += `Total Liabilities & Equity,${data.totalLiabilities + data.totalEquity}\n`;
    } else if (reportType === 'trial-balance') {
      const data = generateTrialBalance();
      csvContent = 'Account Name,Type,Debit,Credit\n';
      data.accountBalances.forEach(acc => {
        csvContent += `${acc.name},${acc.type},${acc.debit},${acc.credit}\n`;
      });
      csvContent += `Total,,${data.totalDebit},${data.totalCredit}\n`;
    } else if (reportType === 'ledger' && selectedAccount) {
      const data = generateLedger(selectedAccount);
      if (data) {
        csvContent = 'Date,Description,Debit,Credit\n';
        data.transactions.forEach(t => {
          csvContent += `${t.date},${t.description},${t.debit},${t.credit}\n`;
        });
        csvContent += `\nClosing Balance,${data.account.balance}\n`;
      }
    }

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportType}-${dateRange.startDate}-to-${dateRange.endDate}.csv`;
    a.click();
  };

  return (
    <div className="p-8">
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800">Reports</h1>
        <p className="text-gray-600 mt-1">Generate and download financial reports</p>
      </header>

      {/* Report Configuration */}
      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Report Type</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportType)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="profit-loss">Profit & Loss</option>
              <option value="balance-sheet">Balance Sheet</option>
              <option value="trial-balance">Trial Balance</option>
              <option value="ledger">Ledger</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Start Date</label>
            <input
              type="date"
              value={dateRange.startDate}
              onChange={(e) => setDateRange({ ...dateRange, startDate: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">End Date</label>
            <input
              type="date"
              value={dateRange.endDate}
              onChange={(e) => setDateRange({ ...dateRange, endDate: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>
          {reportType === 'ledger' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Account</label>
              <select
                value={selectedAccount}
                onChange={(e) => setSelectedAccount(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                <option value="">Select Account</option>
                {accounts.map(acc => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <div className="flex gap-3">
          <button
            onClick={downloadPDF}
            className="px-4 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors"
          >
            Download PDF
          </button>
          <button
            onClick={downloadCSV}
            className="px-4 py-2 bg-success-500 text-white rounded-lg hover:bg-success-700 transition-colors"
          >
            Download CSV
          </button>
        </div>
      </div>

      {/* Report Preview */}
      <div className="bg-white rounded-lg shadow-md overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-800">
            {reportType === 'profit-loss' && 'Profit & Loss Statement'}
            {reportType === 'balance-sheet' && 'Balance Sheet'}
            {reportType === 'trial-balance' && 'Trial Balance'}
            {reportType === 'ledger' && 'Ledger'}
          </h2>
          <p className="text-sm text-gray-600 mt-1">
            Period: {formatDate(dateRange.startDate)} to {formatDate(dateRange.endDate)}
          </p>
        </div>

        <div className="p-6">
          {reportType === 'profit-loss' && <ProfitLossReport data={generateProfitLoss()} />}
          {reportType === 'balance-sheet' && <BalanceSheetReport data={generateBalanceSheet()} />}
          {reportType === 'trial-balance' && <TrialBalanceReport data={generateTrialBalance()} />}
          {reportType === 'ledger' && selectedAccount && (
            <LedgerReport data={generateLedger(selectedAccount)} />
          )}
          {reportType === 'ledger' && !selectedAccount && (
            <div className="text-center text-gray-500 py-8">
              Please select an account to view the ledger
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ProfitLossReport({ data }: { data: { revenueAccounts: Account[]; expenseAccounts: Account[]; totalRevenue: number; totalExpenses: number; netProfit: number } }) {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-gray-800 mb-3">Revenue</h3>
        <table className="w-full">
          <tbody className="divide-y divide-gray-200">
            {data.revenueAccounts.map(acc => (
              <tr key={acc.id}>
                <td className="py-2 text-gray-900">{acc.name}</td>
                <td className="py-2 text-right text-gray-900">{formatCurrency(Math.abs(acc.balance))}</td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className="py-2 text-gray-900">Total Revenue</td>
              <td className="py-2 text-right text-success-700">{formatCurrency(data.totalRevenue)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div>
        <h3 className="text-lg font-semibold text-gray-800 mb-3">Expenses</h3>
        <table className="w-full">
          <tbody className="divide-y divide-gray-200">
            {data.expenseAccounts.map(acc => (
              <tr key={acc.id}>
                <td className="py-2 text-gray-900">{acc.name}</td>
                <td className="py-2 text-right text-gray-900">{formatCurrency(Math.abs(acc.balance))}</td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className="py-2 text-gray-900">Total Expenses</td>
              <td className="py-2 text-right text-danger-700">{formatCurrency(data.totalExpenses)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="border-t-2 border-gray-300 pt-4">
        <div className="flex justify-between text-xl font-bold">
          <span>Net Profit</span>
          <span className={data.netProfit >= 0 ? 'text-success-700' : 'text-danger-700'}>
            {formatCurrency(data.netProfit)}
          </span>
        </div>
      </div>
    </div>
  );
}

function BalanceSheetReport({ data }: { data: { assetAccounts: Account[]; liabilityAccounts: Account[]; equityAccounts: Account[]; totalAssets: number; totalLiabilities: number; totalEquity: number } }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
      <div>
        <h3 className="text-lg font-semibold text-gray-800 mb-3">Assets</h3>
        <table className="w-full">
          <tbody className="divide-y divide-gray-200">
            {data.assetAccounts.map(acc => (
              <tr key={acc.id}>
                <td className="py-2 text-gray-900">{acc.name}</td>
                <td className="py-2 text-right text-gray-900">{formatCurrency(Math.abs(acc.balance))}</td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className="py-2 text-gray-900">Total Assets</td>
              <td className="py-2 text-right text-gray-900">{formatCurrency(data.totalAssets)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div>
        <h3 className="text-lg font-semibold text-gray-800 mb-3">Liabilities & Equity</h3>
        <table className="w-full">
          <tbody className="divide-y divide-gray-200">
            {data.liabilityAccounts.map(acc => (
              <tr key={acc.id}>
                <td className="py-2 text-gray-900">{acc.name}</td>
                <td className="py-2 text-right text-gray-900">{formatCurrency(Math.abs(acc.balance))}</td>
              </tr>
            ))}
            {data.equityAccounts.map(acc => (
              <tr key={acc.id}>
                <td className="py-2 text-gray-900">{acc.name}</td>
                <td className="py-2 text-right text-gray-900">{formatCurrency(Math.abs(acc.balance))}</td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className="py-2 text-gray-900">Total Liabilities & Equity</td>
              <td className="py-2 text-right text-gray-900">
                {formatCurrency(data.totalLiabilities + data.totalEquity)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TrialBalanceReport({ data }: { data: { accountBalances: { name: string; type: string; debit: number; credit: number }[]; totalDebit: number; totalCredit: number } }) {
  return (
    <div>
      <table className="w-full">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Account</th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Debit</th>
            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Credit</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200">
          {data.accountBalances.map((acc, idx) => (
            <tr key={idx}>
              <td className="px-4 py-2 text-gray-900">{acc.name}</td>
              <td className="px-4 py-2 text-gray-500 capitalize">{acc.type}</td>
              <td className="px-4 py-2 text-right text-gray-900">
                {acc.debit > 0 ? formatCurrency(acc.debit) : '-'}
              </td>
              <td className="px-4 py-2 text-right text-gray-900">
                {acc.credit > 0 ? formatCurrency(acc.credit) : '-'}
              </td>
            </tr>
          ))}
          <tr className="font-bold bg-gray-50">
            <td className="px-4 py-3" colSpan={2}>Total</td>
            <td className="px-4 py-3 text-right">{formatCurrency(data.totalDebit)}</td>
            <td className="px-4 py-3 text-right">{formatCurrency(data.totalCredit)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function LedgerReport({ data }: { data: { account: Account; transactions: { date: string; description: string; debit: number; credit: number }[] } | null }) {
  if (!data) return null;

  return (
    <div>
      <div className="mb-4">
        <h3 className="text-lg font-semibold text-gray-800">{data.account.name}</h3>
        <p className="text-sm text-gray-600 capitalize">{data.account.type}</p>
      </div>

      <table className="w-full">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Debit</th>
            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Credit</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200">
          {data.transactions.map((t, idx) => (
            <tr key={idx}>
              <td className="px-4 py-2 text-gray-900">{formatDate(t.date)}</td>
              <td className="px-4 py-2 text-gray-900">{t.description}</td>
              <td className="px-4 py-2 text-right text-gray-900">
                {t.debit > 0 ? formatCurrency(t.debit) : '-'}
              </td>
              <td className="px-4 py-2 text-right text-gray-900">
                {t.credit > 0 ? formatCurrency(t.credit) : '-'}
              </td>
            </tr>
          ))}
          {data.transactions.length === 0 && (
            <tr>
              <td colSpan={4} className="px-4 py-8 text-center text-gray-500">
                No transactions for this account in the selected period
              </td>
            </tr>
          )}
          <tr className="font-bold bg-gray-50">
            <td className="px-4 py-3" colSpan={2}>Closing Balance</td>
            <td className="px-4 py-3 text-right" colSpan={2}>
              {formatCurrency(data.account.balance)}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
