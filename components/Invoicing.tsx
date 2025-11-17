'use client';

import { useEffect, useState } from 'react';
import { dbManager, Invoice, Party, InventoryItem, Account, JournalEntry } from '@/lib/db';
import { generateId, formatCurrency, formatDate } from '@/lib/utils';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

declare module 'jspdf' {
  interface jsPDF {
    autoTable: (options: any) => jsPDF;
  }
}

export default function Invoicing() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [parties, setParties] = useState<Party[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const [form, setForm] = useState({
    partyId: '',
    date: new Date().toISOString().split('T')[0],
    items: [{ itemId: '', quantity: 1, discount: 0, taxRate: 18 }],
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const invoicesData = await dbManager.getAll<Invoice>('invoices');
    const partiesData = await dbManager.getAll<Party>('parties');
    const itemsData = await dbManager.getAll<InventoryItem>('inventory');
    const accountsData = await dbManager.getAll<Account>('accounts');

    setInvoices(invoicesData);
    setParties(partiesData.filter(p => p.type === 'customer'));
    setItems(itemsData);
    setAccounts(accountsData);
  };

  const handleAddItem = () => {
    setForm({
      ...form,
      items: [...form.items, { itemId: '', quantity: 1, discount: 0, taxRate: 18 }],
    });
  };

  const handleRemoveItem = (index: number) => {
    if (form.items.length > 1) {
      const newItems = [...form.items];
      newItems.splice(index, 1);
      setForm({ ...form, items: newItems });
    }
  };

  const calculateInvoice = () => {
    let subtotal = 0;
    let totalDiscount = 0;
    let totalTax = 0;

    const invoiceItems = form.items.map(formItem => {
      const item = items.find(i => i.id === formItem.itemId);
      if (!item) return null;

      const lineTotal = item.unitPrice * formItem.quantity;
      const discountAmount = (lineTotal * formItem.discount) / 100;
      const taxableAmount = lineTotal - discountAmount;
      const taxAmount = (taxableAmount * formItem.taxRate) / 100;
      const amount = taxableAmount + taxAmount;

      subtotal += lineTotal;
      totalDiscount += discountAmount;
      totalTax += taxAmount;

      return {
        itemId: item.id,
        name: item.name,
        quantity: formItem.quantity,
        unitPrice: item.unitPrice,
        discount: formItem.discount,
        taxRate: formItem.taxRate,
        amount: amount,
      };
    }).filter(Boolean);

    return {
      items: invoiceItems,
      subtotal,
      discount: totalDiscount,
      taxAmount: totalTax,
      total: subtotal - totalDiscount + totalTax,
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const party = parties.find(p => p.id === form.partyId);
    if (!party) return;

    const calculated = calculateInvoice();
    const invoiceNumber = `INV-${Date.now()}`;

    // Create invoice
    const newInvoice: Invoice = {
      id: generateId(),
      invoiceNumber,
      date: form.date,
      partyId: party.id,
      partyName: party.name,
      partyAddress: `${party.address}, ${party.city}, ${party.state} - ${party.pincode}`,
      partyGSTIN: party.gstin,
      items: calculated.items as any,
      subtotal: calculated.subtotal,
      taxAmount: calculated.taxAmount,
      discount: calculated.discount,
      total: calculated.total,
      journalEntryId: '',
      createdAt: new Date().toISOString(),
    };

    // Create journal entry
    const debtorAccount = accounts.find(a => a.name.includes('Sundry Debtor') || a.name.includes('Accounts Receivable'));
    const salesAccount = accounts.find(a => a.name.includes('Sales') || a.type === 'revenue');
    const taxAccount = accounts.find(a => a.name.includes('GST') || a.name.includes('Tax'));

    if (debtorAccount && salesAccount) {
      const journalEntry: JournalEntry = {
        id: generateId(),
        date: form.date,
        description: `Invoice ${invoiceNumber} - ${party.name}`,
        entries: [
          {
            accountId: debtorAccount.id,
            accountName: debtorAccount.name,
            debit: calculated.total,
            credit: 0,
          },
          {
            accountId: salesAccount.id,
            accountName: salesAccount.name,
            debit: 0,
            credit: calculated.subtotal - calculated.discount,
          },
        ],
        createdAt: new Date().toISOString(),
      };

      if (taxAccount && calculated.taxAmount > 0) {
        journalEntry.entries.push({
          accountId: taxAccount.id,
          accountName: taxAccount.name,
          debit: 0,
          credit: calculated.taxAmount,
        });
      }

      await dbManager.add('journalEntries', journalEntry);
      newInvoice.journalEntryId = journalEntry.id;

      // Update account balances
      debtorAccount.balance += calculated.total;
      salesAccount.balance -= (calculated.subtotal - calculated.discount);
      if (taxAccount) taxAccount.balance -= calculated.taxAmount;

      await dbManager.put('accounts', debtorAccount);
      await dbManager.put('accounts', salesAccount);
      if (taxAccount) await dbManager.put('accounts', taxAccount);
    }

    // Update inventory
    for (const formItem of form.items) {
      const item = items.find(i => i.id === formItem.itemId);
      if (item) {
        item.quantity -= formItem.quantity;
        await dbManager.put('inventory', item);
      }
    }

    await dbManager.add('invoices', newInvoice);

    setForm({
      partyId: '',
      date: new Date().toISOString().split('T')[0],
      items: [{ itemId: '', quantity: 1, discount: 0, taxRate: 18 }],
    });
    setShowForm(false);
    loadData();
  };

  const generatePDF = async (invoice: Invoice) => {
    const companySettings = await dbManager.get<any>('settings', 'company');
    const company = companySettings || {
      name: 'YOUREKA by QUAZENTA',
      address: 'Company Address',
      city: 'City',
      state: 'State',
      pincode: '000000',
      phone: '0000000000',
      email: 'info@company.com',
      gstin: 'GSTIN000000',
    };

    const doc = new jsPDF();

    // Header
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text(company.name, 105, 20, { align: 'center' });

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(company.address, 105, 28, { align: 'center' });
    doc.text(`${company.city}, ${company.state} - ${company.pincode}`, 105, 33, { align: 'center' });
    doc.text(`Phone: ${company.phone} | Email: ${company.email}`, 105, 38, { align: 'center' });
    doc.text(`GSTIN: ${company.gstin}`, 105, 43, { align: 'center' });

    doc.setDrawColor(0);
    doc.line(10, 48, 200, 48);

    // Invoice details
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('TAX INVOICE', 105, 58, { align: 'center' });

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Invoice No: ${invoice.invoiceNumber}`, 14, 68);
    doc.text(`Date: ${formatDate(invoice.date)}`, 14, 73);

    // Customer details
    doc.setFont('helvetica', 'bold');
    doc.text('Bill To:', 14, 83);
    doc.setFont('helvetica', 'normal');
    doc.text(invoice.partyName, 14, 88);
    doc.text(invoice.partyAddress, 14, 93);
    if (invoice.partyGSTIN) {
      doc.text(`GSTIN: ${invoice.partyGSTIN}`, 14, 98);
    }

    // Items table
    const tableData = invoice.items.map(item => [
      item.name,
      item.quantity.toString(),
      formatCurrency(item.unitPrice),
      `${item.discount}%`,
      `${item.taxRate}%`,
      formatCurrency(item.amount),
    ]);

    doc.autoTable({
      startY: 108,
      head: [['Description', 'Qty', 'Rate', 'Discount', 'Tax', 'Amount']],
      body: tableData,
      theme: 'striped',
      headStyles: { fillColor: [33, 150, 243] },
    });

    const finalY = (doc as any).lastAutoTable.finalY || 108;

    // Totals
    doc.setFont('helvetica', 'bold');
    doc.text('Subtotal:', 140, finalY + 10);
    doc.text(formatCurrency(invoice.subtotal), 190, finalY + 10, { align: 'right' });

    doc.text('Discount:', 140, finalY + 16);
    doc.text(`-${formatCurrency(invoice.discount)}`, 190, finalY + 16, { align: 'right' });

    doc.text('Tax:', 140, finalY + 22);
    doc.text(formatCurrency(invoice.taxAmount), 190, finalY + 22, { align: 'right' });

    doc.setFontSize(12);
    doc.text('Total:', 140, finalY + 30);
    doc.text(formatCurrency(invoice.total), 190, finalY + 30, { align: 'right' });

    // Footer
    doc.setFontSize(9);
    doc.setFont('helvetica', 'italic');
    doc.text('Thank you for your business!', 105, finalY + 45, { align: 'center' });

    // Save
    doc.save(`${invoice.invoiceNumber}.pdf`);
  };

  const filteredInvoices = invoices.filter(invoice =>
    invoice.invoiceNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
    invoice.partyName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="p-8">
      <header className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-800">Invoicing</h1>
          <p className="text-gray-600 mt-1">Create and manage invoices</p>
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="px-4 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors"
        >
          + Create Invoice
        </button>
      </header>

      {/* Invoice Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 overflow-y-auto">
          <div className="bg-white rounded-lg p-8 max-w-4xl w-full mx-4 my-8">
            <h2 className="text-2xl font-bold mb-6">Create New Invoice</h2>

            <form onSubmit={handleSubmit}>
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Customer *</label>
                  <select
                    value={form.partyId}
                    onChange={(e) => setForm({ ...form, partyId: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                    required
                  >
                    <option value="">Select Customer</option>
                    {parties.map(party => (
                      <option key={party.id} value={party.id}>
                        {party.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Invoice Date *</label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                    required
                  />
                </div>
              </div>

              <div className="mb-4">
                <h3 className="font-semibold mb-2">Invoice Items</h3>
                <div className="space-y-3">
                  {form.items.map((formItem, index) => {
                    const item = items.find(i => i.id === formItem.itemId);
                    const lineTotal = item ? item.unitPrice * formItem.quantity : 0;
                    const discount = (lineTotal * formItem.discount) / 100;
                    const taxable = lineTotal - discount;
                    const tax = (taxable * formItem.taxRate) / 100;
                    const total = taxable + tax;

                    return (
                      <div key={index} className="grid grid-cols-6 gap-2 items-start">
                        <div className="col-span-2">
                          <select
                            value={formItem.itemId}
                            onChange={(e) => {
                              const newItems = [...form.items];
                              newItems[index] = { ...newItems[index], itemId: e.target.value };
                              setForm({ ...form, items: newItems });
                            }}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                            required
                          >
                            <option value="">Select Item</option>
                            {items.map(item => (
                              <option key={item.id} value={item.id}>
                                {item.name} ({formatCurrency(item.unitPrice)})
                              </option>
                            ))}
                          </select>
                        </div>
                        <input
                          type="number"
                          min="1"
                          value={formItem.quantity}
                          onChange={(e) => {
                            const newItems = [...form.items];
                            newItems[index] = { ...newItems[index], quantity: parseInt(e.target.value) || 1 };
                            setForm({ ...form, items: newItems });
                          }}
                          placeholder="Qty"
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                          required
                        />
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={formItem.discount}
                          onChange={(e) => {
                            const newItems = [...form.items];
                            newItems[index] = { ...newItems[index], discount: parseFloat(e.target.value) || 0 };
                            setForm({ ...form, items: newItems });
                          }}
                          placeholder="Disc %"
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                        />
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={formItem.taxRate}
                          onChange={(e) => {
                            const newItems = [...form.items];
                            newItems[index] = { ...newItems[index], taxRate: parseFloat(e.target.value) || 0 };
                            setForm({ ...form, items: newItems });
                          }}
                          placeholder="Tax %"
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                        />
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">{formatCurrency(total)}</span>
                          {form.items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(index)}
                              className="px-2 py-1 text-danger-500 hover:bg-danger-50 rounded"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="mt-3 px-4 py-2 text-primary-600 hover:bg-primary-50 rounded-lg border border-primary-300"
                >
                  + Add Item
                </button>
              </div>

              <div className="mb-4 p-4 bg-gray-50 rounded-lg">
                <div className="flex justify-between text-sm mb-1">
                  <span>Subtotal:</span>
                  <span>{formatCurrency(calculateInvoice().subtotal)}</span>
                </div>
                <div className="flex justify-between text-sm mb-1">
                  <span>Discount:</span>
                  <span>-{formatCurrency(calculateInvoice().discount)}</span>
                </div>
                <div className="flex justify-between text-sm mb-2">
                  <span>Tax:</span>
                  <span>{formatCurrency(calculateInvoice().taxAmount)}</span>
                </div>
                <div className="flex justify-between text-lg font-bold border-t pt-2">
                  <span>Total:</span>
                  <span>{formatCurrency(calculateInvoice().total)}</span>
                </div>
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600"
                >
                  Create Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="bg-white rounded-lg shadow-md p-4 mb-6">
        <input
          type="text"
          placeholder="Search invoices..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
        />
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-lg shadow-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Invoice #</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Customer</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Amount</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredInvoices.map(invoice => (
                <tr key={invoice.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    {invoice.invoiceNumber}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {formatDate(invoice.date)}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-900">{invoice.partyName}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-semibold text-gray-900">
                    {formatCurrency(invoice.total)}
                  </td>
                  <td className="px-6 py-4 text-sm text-right">
                    <button
                      onClick={() => generatePDF(invoice)}
                      className="text-primary-600 hover:text-primary-800"
                    >
                      Download PDF
                    </button>
                  </td>
                </tr>
              ))}
              {filteredInvoices.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                    No invoices found. Create your first invoice!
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
