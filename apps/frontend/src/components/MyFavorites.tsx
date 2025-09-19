import React, { useState, useEffect, useCallback } from 'react';
import { useWeb3 } from '../contexts/Web3Context';
import { vectorSearchService, Favorite } from '../services/vectorSearchService';

const MyFavorites: React.FC = () => {
  const { address: account, isConnected } = useWeb3();
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isRemoving, setIsRemoving] = useState<{[key: string]: boolean}>({});

  const fetchFavorites = useCallback(async () => {
    if (!account || !isConnected) return;
    
    try {
      setIsLoading(true);
      setError(null);
      const result = await vectorSearchService.getUserFavorites(account);
      setFavorites(result.favorites);
    } catch (error) {
      console.error('[MyFavorites] Error fetching favorites:', error);
      setError('Failed to fetch favorites: ' + (error instanceof Error ? error.message : String(error)));
    } finally {
      setIsLoading(false);
    }
  }, [account, isConnected]);

  const removeFavorite = useCallback(async (contract: string, tokenId: number) => {
    if (!account) return;
    
    const favoriteKey = `${contract}_${tokenId}`;
    
    try {
      setIsRemoving(prev => ({ ...prev, [favoriteKey]: true }));
      await vectorSearchService.removeFavorite(account, contract, tokenId);
      
      // Remove from local state
      setFavorites(prev => prev.filter(fav => 
        !(fav.contract === contract && fav.tokenId === tokenId)
      ));
    } catch (error) {
      console.error('[MyFavorites] Error removing favorite:', error);
    } finally {
      setIsRemoving(prev => ({ ...prev, [favoriteKey]: false }));
    }
  }, [account]);

  useEffect(() => {
    if (isConnected && account) {
      fetchFavorites();
    } else {
      setFavorites([]);
    }
  }, [isConnected, account, fetchFavorites]);

  if (!isConnected || !account) {
    return (
      <div className="minter-container p-6 max-w-4xl mx-auto bg-gray-800 rounded-lg shadow-lg">
        <h2 className="text-2xl font-bold text-white mb-6 text-center">My Favorites</h2>
        <div className="flex flex-col items-center">
          <p className="text-gray-300 text-center">Please connect your wallet to view your favorites</p>
        </div>
      </div>
    );
  }

  return (
    <div className="minter-container p-6 max-w-4xl mx-auto bg-gray-800 rounded-lg shadow-lg">
      <h2 className="text-2xl font-bold text-white mb-6 text-center">My Favorites</h2>
      
      {isLoading ? (
        <div className="text-center text-gray-400">Loading your favorites...</div>
      ) : error ? (
        <div className="text-center text-red-400">{error}</div>
      ) : favorites.length > 0 ? (
        <div>
          <p className="text-gray-300 mb-4 text-center">
            You have {favorites.length} favorite{favorites.length !== 1 ? 's' : ''}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {favorites.map((favorite) => {
              const favoriteKey = `${favorite.contract}_${favorite.tokenId}`;
              const isRemovingThis = isRemoving[favoriteKey] || false;
              const mintData = favorite.mint_data;
              
              return (
                <div key={favoriteKey} className="bg-gray-700 p-4 rounded-lg">
                  <div className="relative">
                    <div
                      className="aspect-square bg-white rounded mb-2 flex items-center justify-center overflow-hidden p-2"
                      dangerouslySetInnerHTML={{ __html: mintData.svg }}
                    />
                    <button
                      onClick={() => removeFavorite(favorite.contract, favorite.tokenId)}
                      disabled={isRemovingThis}
                      className={`absolute top-2 right-2 p-2 rounded-full transition-colors bg-red-500 hover:bg-red-600 text-white ${
                        isRemovingThis ? 'opacity-50 cursor-not-allowed' : ''
                      }`}
                      title="Remove from favorites"
                    >
                      {isRemovingThis ? (
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      ) : (
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                        </svg>
                      )}
                    </button>
                  </div>
                  <div className="text-center">
                    <p className="text-white text-sm mb-1">Token ID: {favorite.tokenId}</p>
                    <p className="text-gray-400 text-xs mb-2">
                      Contract: {favorite.contract.slice(0, 6)}...{favorite.contract.slice(-4)}
                    </p>
                    <p className="text-gray-400 text-xs">
                      Favorited: {new Date(favorite.favorited_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="text-center text-gray-400">
          <p>No favorites yet. Start by minting some NFTs and adding them to your favorites!</p>
        </div>
      )}
    </div>
  );
};

export default MyFavorites;
