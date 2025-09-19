import React, { useState, useEffect, useCallback } from 'react';
import GameOfLifeNFTAbi from '../abi/GameOfLifeNFT.json';
import { useWeb3 } from '../contexts/Web3Context';
import { localhost } from '../constants';
import SimilarMints from './SimilarMints';
import { vectorSearchService } from '../services/vectorSearchService';


interface TokenData {
  id: bigint;
  uri: string;
}

interface MinterProps {
  contractAddress: string;
  name: string;
  abi?: any;
}

const Minter: React.FC<MinterProps> = ({ contractAddress, name, abi }) => {
  const usedAbi = abi || GameOfLifeNFTAbi;
  const { publicClient, walletClient, address: account, isConnected, connect } = useWeb3();

  React.useEffect(() => {
    if (!isConnected && typeof window !== 'undefined' && (window as any).ethereum) {
      connect();
    }
  }, [isConnected, connect]);
  const [tokenData, setTokenData] = useState<TokenData[]>([]);
  
  const [isLoading, setIsLoading] = useState(false);
  const [isMinting, setIsMinting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSimilarMints, setShowSimilarMints] = useState(false);
  const [selectedTokenSvg, setSelectedTokenSvg] = useState<string>('');
  const [selectedTokenId, setSelectedTokenId] = useState<bigint>(0n);
  const [favoriteStatus, setFavoriteStatus] = useState<{[key: string]: boolean}>({});
  const [isTogglingFavorite, setIsTogglingFavorite] = useState<{[key: string]: boolean}>({});

  const fetchUserMints = useCallback(async () => {
    if (!publicClient || !account) return;
    if (!contractAddress || contractAddress.length !== 42) {
      console.error('[Minter] Invalid contract address:', contractAddress);
      setError('Invalid contract address: ' + contractAddress);
      setTokenData([]);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const logs = await publicClient.getLogs({
        address: contractAddress as `0x${string}`,
        event: usedAbi.find((e: any) => e.type === 'event' && e.name === 'Transfer') as any,
        fromBlock: 0n,
        toBlock: 'latest',
      });
      // Only keep tokens minted to this user
      const tokenIds = logs
        .filter((log: any) => log.args && log.args.to && log.args.to.toLowerCase() === account.toLowerCase())
        .map((log: any) => log.args.tokenId as bigint);
      
      if (tokenIds.length === 0) {
        setTokenData([]);
        setIsLoading(false);
        return;
      }
      const tokenDataPromises = tokenIds.map(async (id: bigint) => {
        try {
          // Try to get cached tokenURI first for better performance
          let uri: string;
          try {
            uri = await vectorSearchService.getTokenURI(contractAddress, parseInt(id.toString()));
            console.log(`[Minter] Using cached tokenURI for ${id.toString()}`);
          } catch (cacheError) {
            // Fallback to blockchain call if not in cache
            console.log(`[Minter] Cache miss for ${id.toString()}, fetching from blockchain`);
            uri = await publicClient.readContract({
              address: contractAddress as `0x${string}`,
              abi: usedAbi,
              functionName: 'tokenURI',
              args: [id]
            }) as string;
          }
          return { id, uri };
        } catch (e) {
          console.error('[Minter] Error reading tokenURI for', id.toString(), e);
          return { id, uri: 'ERROR' };
        }
      });
      const tokenDataResults = await Promise.all(tokenDataPromises);
      setTokenData(tokenDataResults);
      
      // Store each mint in the vector search backend and check favorite status
      tokenDataResults.forEach(({ id, uri }: { id: bigint; uri: string }) => {
        if (uri && uri !== 'ERROR') {
          storeMintInBackend(id, uri);
          checkFavoriteStatus(id);
        }
      });
      
    } catch (error) {
      console.error('[Minter] Error fetching NFTs:', error);
      setError('Failed to fetch NFTs: ' + (error instanceof Error ? error.message : String(error)));
      setTokenData([]);
    } finally {
      setIsLoading(false);
    }
  }, [account, publicClient, contractAddress, abi]);

  // Mint NFT
  const handleMint = useCallback(async () => {
    if (!contractAddress || contractAddress.length !== 42) {
      setError('Invalid contract address: ' + contractAddress);
      console.error('[Minter] Invalid contract address:', contractAddress);
      return;
    }
    if (!walletClient || !account) {
      console.error('[Minter] Not connected to wallet');
      return;
    }
    try {
      setError(null);
      setIsMinting(true);
      try {
        await Promise.race([
          walletClient.writeContract({
            address: contractAddress as `0x${string}`,
            abi: usedAbi,
            functionName: 'mint',
            account: account as `0x${string}`,
            args: [],
            chain: localhost
          }),
          new Promise((_, reject) => setTimeout(() => {
            reject(new Error('writeContract timed out after 30s'));
          }, 30000))
        ]);
        console.log('[Minter] Mint transaction sent!');
      } catch (err) {
        console.error('[Minter] Error during mint:', err);
        throw err;
      }
      setTimeout(() => fetchUserMints(), 2000);
    } catch (error) {
      console.error('[Minter] Mint failed:', error);
      setError('Mint failed');
    } finally {
      setIsMinting(false);
    }
  }, [walletClient, account, contractAddress, abi, fetchUserMints]);

  // Store mint in vector search backend
  const storeMintInBackend = useCallback(async (tokenId: bigint, svg: string) => {
    if (!account || !contractAddress) return;
    
    try {
      await vectorSearchService.storeMint({
        contract: contractAddress,
        tokenId: parseInt(tokenId.toString()),
        owner: account,
        svg: svg
      });
      console.log(`[Minter] Stored mint ${tokenId} in vector search backend`);
    } catch (error) {
      console.error('[Minter] Failed to store mint in backend:', error);
      // Don't show error to user as this is a background operation
    }
  }, [account, contractAddress]);

  // Show similar mints for a token
  const handleShowSimilarMints = useCallback((tokenId: bigint, svg: string) => {
    setSelectedTokenId(tokenId);
    setSelectedTokenSvg(svg);
    setShowSimilarMints(true);
  }, []);

  // Close similar mints modal
  const handleCloseSimilarMints = useCallback(() => {
    setShowSimilarMints(false);
    setSelectedTokenSvg('');
    setSelectedTokenId(0n);
  }, []);

  // Check if a mint is favorited
  const checkFavoriteStatus = useCallback(async (tokenId: bigint) => {
    if (!account || !contractAddress) return;
    
    try {
      const result = await vectorSearchService.checkFavorite(account, contractAddress, parseInt(tokenId.toString()));
      setFavoriteStatus(prev => ({
        ...prev,
        [tokenId.toString()]: result.is_favorited
      }));
    } catch (error) {
      console.error('[Minter] Failed to check favorite status:', error);
    }
  }, [account, contractAddress]);

  // Toggle favorite status
  const toggleFavorite = useCallback(async (tokenId: bigint) => {
    if (!account || !contractAddress) return;
    
    const tokenKey = tokenId.toString();
    const isCurrentlyFavorited = favoriteStatus[tokenKey];
    
    try {
      setIsTogglingFavorite(prev => ({ ...prev, [tokenKey]: true }));
      
      if (isCurrentlyFavorited) {
        // Remove from favorites
        await vectorSearchService.removeFavorite(account, contractAddress, parseInt(tokenId.toString()));
        setFavoriteStatus(prev => ({
          ...prev,
          [tokenKey]: false
        }));
      } else {
        // Add to favorites
        await vectorSearchService.addFavorite({
          contract: contractAddress,
          tokenId: parseInt(tokenId.toString()),
          user_address: account
        });
        setFavoriteStatus(prev => ({
          ...prev,
          [tokenKey]: true
        }));
      }
    } catch (error) {
      console.error('[Minter] Failed to toggle favorite:', error);
    } finally {
      setIsTogglingFavorite(prev => ({ ...prev, [tokenKey]: false }));
    }
  }, [account, contractAddress, favoriteStatus]);

  useEffect(() => {
    if (isConnected && account && publicClient) {
      fetchUserMints();
      const interval = setInterval(fetchUserMints, 10000); // Refresh every 10 seconds
      return () => clearInterval(interval);
    } else {
      setTokenData([]);
      (0n);
    }
  }, [isConnected, account, publicClient, fetchUserMints]);

  return (
    <div className="minter-container p-6 max-w-2xl mx-auto bg-gray-800 rounded-lg shadow-lg">
      <h2 className="text-2xl font-bold text-white mb-2 text-center">Game of Life NFT Minter</h2>
      {name && (
        <h3 className="text-lg font-semibold text-blue-300 mb-6 text-center">{name}</h3>
      )}
      {!isConnected || !account ? (
        <div className="flex flex-col items-center">
          <p className="text-gray-300 text-center">Please connect your wallet to mint an NFT</p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-col items-center">
            <button
              onClick={handleMint}
              disabled={isMinting || !isConnected}
              className={`px-6 py-3 rounded-lg font-medium text-white ${
                isMinting || !isConnected
                  ? 'bg-gray-500 cursor-not-allowed'
                  : 'bg-blue-600 hover:bg-blue-700'
              } transition-colors`}
            >
              {isMinting ? 'Minting...' : 'Mint NFT'}
            </button>
            {error && <p className="mt-2 text-red-400 text-sm">{error}</p>}
          </div>

          {isLoading ? (
            <div className="text-center text-gray-400">Loading your NFTs...</div>
          ) : (
            <React.Fragment>
              {tokenData.length > 0 ? (
                <div>
                  <h3 className="text-xl font-semibold text-white mb-4">
                    Your NFTs ({tokenData.length.toString()}):
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {tokenData.map(({ id, uri }) => {
                      const tokenKey = id.toString();
                      const isFavorited = favoriteStatus[tokenKey] || false;
                      const isToggling = isTogglingFavorite[tokenKey] || false;
                      
                      return (
                        <div key={id.toString()} className="bg-gray-700 p-4 rounded-lg">
                          <div className="relative">
                            <div
                              className="aspect-square bg-white rounded mb-2 flex items-center justify-center overflow-hidden p-2"
                              dangerouslySetInnerHTML={{ __html: uri }}
                            />
                            <button
                              onClick={() => toggleFavorite(id)}
                              disabled={isToggling}
                              className={`absolute top-2 right-2 p-2 rounded-full transition-colors ${
                                isFavorited 
                                  ? 'bg-yellow-500 hover:bg-yellow-600 text-white' 
                                  : 'bg-gray-600 hover:bg-gray-500 text-gray-300'
                              } ${isToggling ? 'opacity-50 cursor-not-allowed' : ''}`}
                              title={isFavorited ? 'Remove from favorites' : 'Add to favorites'}
                            >
                              {isToggling ? (
                                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                              ) : (
                                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                                </svg>
                              )}
                            </button>
                          </div>
                          <p className="text-white text-center mb-2">Token ID: {id.toString()}</p>
                          <button
                            onClick={() => handleShowSimilarMints(id, uri)}
                            className="w-full px-3 py-1 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 transition-colors"
                          >
                            Find Similar
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p className="text-gray-400">No NFTs found for your account.</p>
              )}
            </React.Fragment>
          )}
        </div>
      )}
      
      {/* Similar Mints Modal */}
      {showSimilarMints && (
        <SimilarMints
          currentSvg={selectedTokenSvg}
          contract={contractAddress}
          tokenId={parseInt(selectedTokenId.toString())}
          onClose={handleCloseSimilarMints}
        />
      )}
    </div>
  );
};

export default Minter;
