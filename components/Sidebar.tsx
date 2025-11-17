'use client';

interface SidebarProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

export default function Sidebar({ activeTab, onTabChange }: SidebarProps) {
  const menuItems = [
    { id: 'dashboard', name: 'Dashboard', icon: '📊' },
    { id: 'journal', name: 'Journal', icon: '📝' },
    { id: 'parties', name: 'Parties', icon: '👥' },
    { id: 'inventory', name: 'Inventory', icon: '📦' },
    { id: 'invoicing', name: 'Invoicing', icon: '🧾' },
    { id: 'reports', name: 'Reports', icon: '📈' },
    { id: 'settings', name: 'Settings', icon: '⚙️' },
  ];

  return (
    <aside className="w-64 bg-white shadow-lg flex flex-col" role="navigation" aria-label="Main navigation">
      <div className="p-6 border-b border-gray-200">
        <h1 className="text-2xl font-bold text-primary-700">YOUREKA</h1>
        <p className="text-sm text-gray-500">by QUAZENTA</p>
      </div>
      <nav className="flex-1 overflow-y-auto">
        <ul className="py-4">
          {menuItems.map((item) => (
            <li key={item.id}>
              <button
                onClick={() => onTabChange(item.id)}
                className={`w-full text-left px-6 py-3 flex items-center space-x-3 transition-colors ${
                  activeTab === item.id
                    ? 'bg-primary-50 text-primary-700 border-r-4 border-primary-700'
                    : 'text-gray-700 hover:bg-gray-50'
                }`}
                aria-current={activeTab === item.id ? 'page' : undefined}
              >
                <span className="text-2xl" role="img" aria-hidden="true">{item.icon}</span>
                <span className="font-medium">{item.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}
