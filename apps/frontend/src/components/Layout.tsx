import { Link, Outlet } from 'react-router-dom';
import { useWeb3 } from '../contexts/Web3Context';
import { useState } from 'react';
import ActivityTicket from './ActivityTicket';

export default function Layout() {
  const { isConnected, address, connect, disconnect } = useWeb3();
  const [showActivitySidebar, setShowActivitySidebar] = useState(false);

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      <nav className="bg-gray-800 p-4">
        <div className="container mx-auto flex justify-between items-center">
          <Link to="/" className="text-xl font-bold">NFT Workshop</Link>
          <div className="space-x-4 flex items-center">
            <Link to="/rust-stylus" className="hover:text-blue-400">Rust + Stylus</Link>
            <Link to="/solidity" className="hover:text-blue-400">Solidity</Link>
            <Link to="/solidity-stylus" className="hover:text-blue-400">Solidity + Stylus</Link>
            <Link to="/favorites" className="hover:text-blue-400">My Favorites</Link>
            <button
              onClick={() => setShowActivitySidebar(!showActivitySidebar)}
              className="hover:text-blue-400 flex items-center space-x-1"
              title="Toggle Activity Feed"
            >
              <span>📊</span>
              <span>Activity</span>
            </button>
            {/* Wallet Connect Button */}
            {isConnected ? (
              <>
                <span className="bg-gray-700 rounded px-3 py-1 text-sm font-mono mr-2">
                  {address && `${address.slice(0, 6)}...${address.slice(-4)}`}
                </span>
                <button
                  className="bg-red-600 hover:bg-red-700 text-white px-3 py-1 rounded"
                  onClick={disconnect}
                >
                  Disconnect
                </button>
              </>
            ) : (
              <button
                className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded"
                onClick={connect}
              >
                Connect Wallet
              </button>
            )}
          </div>
        </div>
      </nav>
      <div className="flex">
        <main className={`flex-1 container mx-auto p-4 ${showActivitySidebar ? 'mr-80' : ''}`}>
          <Outlet />
        </main>
        {showActivitySidebar && (
          <div className="fixed right-0 top-16 h-screen w-80 bg-gray-800 border-l border-gray-700 p-4 overflow-y-auto z-10">
            <ActivityTicket />
          </div>
        )}
      </div>
    </div>
  );
}
