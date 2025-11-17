'use client';

import { useEffect, useState } from 'react';
import { dbManager, InventoryItem, Warehouse } from '@/lib/db';
import { generateId, formatCurrency } from '@/lib/utils';

export default function Inventory() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [showItemForm, setShowItemForm] = useState(false);
  const [showWarehouseForm, setShowWarehouseForm] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterWarehouse, setFilterWarehouse] = useState<string>('all');

  const [itemForm, setItemForm] = useState<Omit<InventoryItem, 'id' | 'createdAt'>>({
    sku: '',
    name: '',
    description: '',
    unitPrice: 0,
    quantity: 0,
    warehouseId: '',
    reorderPoint: 10,
  });

  const [warehouseForm, setWarehouseForm] = useState({
    name: '',
    address: '',
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const itemsData = await dbManager.getAll<InventoryItem>('inventory');
    const warehousesData = await dbManager.getAll<Warehouse>('warehouses');
    setItems(itemsData);
    setWarehouses(warehousesData);
  };

  const handleSubmitItem = async (e: React.FormEvent) => {
    e.preventDefault();

    if (editingItem) {
      const updated: InventoryItem = { ...editingItem, ...itemForm };
      await dbManager.put('inventory', updated);
      setEditingItem(null);
    } else {
      const newItem: InventoryItem = {
        id: generateId(),
        ...itemForm,
        createdAt: new Date().toISOString(),
      };
      await dbManager.add('inventory', newItem);
    }

    resetItemForm();
    loadData();
  };

  const handleSubmitWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();

    const newWarehouse: Warehouse = {
      id: generateId(),
      ...warehouseForm,
      createdAt: new Date().toISOString(),
    };

    await dbManager.add('warehouses', newWarehouse);
    setWarehouseForm({ name: '', address: '' });
    setShowWarehouseForm(false);
    loadData();
  };

  const handleEditItem = (item: InventoryItem) => {
    setEditingItem(item);
    setItemForm({
      sku: item.sku,
      name: item.name,
      description: item.description,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      warehouseId: item.warehouseId,
      reorderPoint: item.reorderPoint,
    });
    setShowItemForm(true);
  };

  const handleDeleteItem = async (id: string) => {
    if (confirm('Are you sure you want to delete this item?')) {
      await dbManager.delete('inventory', id);
      loadData();
    }
  };

  const resetItemForm = () => {
    setItemForm({
      sku: '',
      name: '',
      description: '',
      unitPrice: 0,
      quantity: 0,
      warehouseId: '',
      reorderPoint: 10,
    });
    setShowItemForm(false);
    setEditingItem(null);
  };

  const filteredItems = items
    .filter(item => filterWarehouse === 'all' || item.warehouseId === filterWarehouse)
    .filter(item =>
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.description.toLowerCase().includes(searchTerm.toLowerCase())
    );

  const getWarehouseName = (warehouseId: string) => {
    const warehouse = warehouses.find(w => w.id === warehouseId);
    return warehouse ? warehouse.name : 'Unknown';
  };

  return (
    <div className="p-8">
      <header className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-800">Inventory Management</h1>
          <p className="text-gray-600 mt-1">Manage stock across warehouses</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setShowWarehouseForm(true)}
            className="px-4 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors"
          >
            + Add Warehouse
          </button>
          <button
            onClick={() => setShowItemForm(true)}
            className="px-4 py-2 bg-success-500 text-white rounded-lg hover:bg-success-700 transition-colors"
          >
            + Add Item
          </button>
        </div>
      </header>

      {/* Warehouse Form Modal */}
      {showWarehouseForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-8 max-w-md w-full mx-4">
            <h2 className="text-2xl font-bold mb-6">Add New Warehouse</h2>
            <form onSubmit={handleSubmitWarehouse}>
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">Warehouse Name</label>
                <input
                  type="text"
                  value={warehouseForm.name}
                  onChange={(e) => setWarehouseForm({ ...warehouseForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  required
                />
              </div>
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">Address</label>
                <input
                  type="text"
                  value={warehouseForm.address}
                  onChange={(e) => setWarehouseForm({ ...warehouseForm, address: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  required
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowWarehouseForm(false)}
                  className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600"
                >
                  Create Warehouse
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Item Form Modal */}
      {showItemForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 overflow-y-auto">
          <div className="bg-white rounded-lg p-8 max-w-2xl w-full mx-4 my-8">
            <h2 className="text-2xl font-bold mb-6">
              {editingItem ? 'Edit Item' : 'Add New Item'}
            </h2>

            <form onSubmit={handleSubmitItem}>
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">SKU *</label>
                  <input
                    type="text"
                    value={itemForm.sku}
                    onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Item Name *</label>
                  <input
                    type="text"
                    value={itemForm.name}
                    onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                    required
                  />
                </div>
              </div>

              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
                <textarea
                  value={itemForm.description}
                  onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  rows={3}
                />
              </div>

              <div className="grid grid-cols-3 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Unit Price *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={itemForm.unitPrice}
                    onChange={(e) => setItemForm({ ...itemForm, unitPrice: parseFloat(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Quantity *</label>
                  <input
                    type="number"
                    value={itemForm.quantity}
                    onChange={(e) => setItemForm({ ...itemForm, quantity: parseInt(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Reorder Point *</label>
                  <input
                    type="number"
                    value={itemForm.reorderPoint}
                    onChange={(e) => setItemForm({ ...itemForm, reorderPoint: parseInt(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                    required
                  />
                </div>
              </div>

              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">Warehouse *</label>
                <select
                  value={itemForm.warehouseId}
                  onChange={(e) => setItemForm({ ...itemForm, warehouseId: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  required
                >
                  <option value="">Select Warehouse</option>
                  {warehouses.map(warehouse => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={resetItemForm}
                  className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-success-500 text-white rounded-lg hover:bg-success-700"
                >
                  {editingItem ? 'Update' : 'Create'} Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-lg shadow-md p-4 mb-6">
        <div className="flex flex-wrap gap-4">
          <input
            type="text"
            placeholder="Search items..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="flex-1 min-w-64 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
          <select
            value={filterWarehouse}
            onChange={(e) => setFilterWarehouse(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            <option value="all">All Warehouses</option>
            {warehouses.map(warehouse => (
              <option key={warehouse.id} value={warehouse.id}>
                {warehouse.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Stock Alerts */}
      {items.filter(item => item.quantity <= item.reorderPoint).length > 0 && (
        <div className="bg-danger-50 border border-danger-200 rounded-lg p-4 mb-6">
          <h3 className="text-danger-700 font-semibold mb-2">⚠️ Stock Alerts</h3>
          <ul className="text-danger-600 text-sm space-y-1">
            {items
              .filter(item => item.quantity <= item.reorderPoint)
              .map(item => (
                <li key={item.id}>
                  {item.name} (SKU: {item.sku}) - Current: {item.quantity}, Reorder: {item.reorderPoint}
                </li>
              ))}
          </ul>
        </div>
      )}

      {/* Items Table */}
      <div className="bg-white rounded-lg shadow-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">SKU</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Item Name</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Warehouse</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Unit Price</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Quantity</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Value</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredItems.map(item => (
                <tr key={item.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    {item.sku}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-900">{item.name}</td>
                  <td className="px-6 py-4 text-sm text-gray-500">{item.description}</td>
                  <td className="px-6 py-4 text-sm text-gray-500">{getWarehouseName(item.warehouseId)}</td>
                  <td className="px-6 py-4 text-sm text-right text-gray-900">
                    {formatCurrency(item.unitPrice)}
                  </td>
                  <td className="px-6 py-4 text-sm text-right">
                    <span className={item.quantity <= item.reorderPoint ? 'text-danger-500 font-semibold' : 'text-gray-900'}>
                      {item.quantity}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-right text-gray-900">
                    {formatCurrency(item.unitPrice * item.quantity)}
                  </td>
                  <td className="px-6 py-4 text-sm text-right space-x-3">
                    <button
                      onClick={() => handleEditItem(item)}
                      className="text-primary-600 hover:text-primary-800"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteItem(item.id)}
                      className="text-danger-500 hover:text-danger-700"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-gray-500">
                    No items found. Create your first inventory item!
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Warehouses List */}
      <div className="mt-8 bg-white rounded-lg shadow-md overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-800">Warehouses</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-6">
          {warehouses.map(warehouse => (
            <div key={warehouse.id} className="border border-gray-200 rounded-lg p-4">
              <h3 className="font-semibold text-gray-800">{warehouse.name}</h3>
              <p className="text-sm text-gray-500">{warehouse.address}</p>
              <p className="text-xs text-gray-400 mt-2">
                Items: {items.filter(item => item.warehouseId === warehouse.id).length}
              </p>
            </div>
          ))}
          {warehouses.length === 0 && (
            <div className="col-span-full text-center text-gray-500 py-8">
              No warehouses yet. Create your first warehouse!
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
