// Vector Search API Service
const API_BASE_URL = (import.meta as any).env.VITE_VECTOR_API_URL || 'http://localhost:8000';

export interface MintRequest {
  contract: string;
  tokenId: number;
  owner: string;
  svg: string;
}

export interface SimilarMint {
  contract: string;
  tokenId: number;
  owner: string;
  svg: string;
  similarity_score: number;
}

export interface SimilaritySearchRequest {
  svg: string;
  limit?: number;
}

export interface SimilaritySearchResponse {
  similar_mints: SimilarMint[];
}

export interface FavoriteRequest {
  contract: string;
  tokenId: number;
  user_address: string;
}

export interface FavoriteResponse {
  contract: string;
  tokenId: number;
  user_address: string;
  favorited_at: string;
  mint_data: any;
}

export interface Favorite {
  contract: string;
  tokenId: number;
  user_address: string;
  favorited_at: string;
  mint_data: any;
}

export interface ActivityEvent {
  type: string;
  kind: string;
  owner: string;
  tokenId: number;
  ts: string;
}

export interface ActivityResponse {
  activities: ActivityEvent[];
  count: number;
}

class VectorSearchService {
  private baseUrl: string;

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  async storeMint(mintData: MintRequest): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/mints`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(mintData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error storing mint:', error);
      throw error;
    }
  }

  async findSimilarMints(searchData: SimilaritySearchRequest): Promise<SimilaritySearchResponse> {
    try {
      const response = await fetch(`${this.baseUrl}/search/similar`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(searchData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error finding similar mints:', error);
      throw error;
    }
  }

  async getMint(contract: string, tokenId: number): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/mints/${contract}/${tokenId}`);

      if (!response.ok) {
        if (response.status === 404) {
          return null;
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error getting mint:', error);
      throw error;
    }
  }

  async getMintsByOwner(owner: string, limit: number = 10): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/mints/owner/${owner}?limit=${limit}`);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error getting mints by owner:', error);
      throw error;
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/health`);
      return response.ok;
    } catch (error) {
      console.error('Health check failed:', error);
      return false;
    }
  }

  async addFavorite(favoriteData: FavoriteRequest): Promise<FavoriteResponse> {
    try {
      const response = await fetch(`${this.baseUrl}/favorites`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(favoriteData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error adding favorite:', error);
      throw error;
    }
  }

  async removeFavorite(userAddress: string, contract: string, tokenId: number): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/favorites/${userAddress}/${contract}/${tokenId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error removing favorite:', error);
      throw error;
    }
  }

  async getUserFavorites(userAddress: string, limit: number = 50): Promise<{favorites: Favorite[], count: number}> {
    try {
      const response = await fetch(`${this.baseUrl}/favorites/${userAddress}?limit=${limit}`);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error getting user favorites:', error);
      throw error;
    }
  }

  async checkFavorite(userAddress: string, contract: string, tokenId: number): Promise<{is_favorited: boolean, favorited_at?: string}> {
    try {
      const response = await fetch(`${this.baseUrl}/favorites/${userAddress}/${contract}/${tokenId}`);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error checking favorite:', error);
      throw error;
    }
  }

  async getTokenURI(contract: string, tokenId: number): Promise<string> {
    try {
      const response = await fetch(`${this.baseUrl}/mints/${contract}/${tokenId}/uri`);

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error('TokenURI not found in cache');
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data.tokenURI;
    } catch (error) {
      console.error('Error getting cached tokenURI:', error);
      throw error;
    }
  }

  async getActivity(limit: number = 10): Promise<ActivityResponse> {
    try {
      const response = await fetch(`${this.baseUrl}/activity?limit=${limit}`);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error getting activity:', error);
      throw error;
    }
  }
}

export const vectorSearchService = new VectorSearchService();
export default vectorSearchService;
