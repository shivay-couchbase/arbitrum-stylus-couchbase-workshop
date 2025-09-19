#!/usr/bin/env python3

import os
import sys
import json
import base64
from typing import List, Optional
from datetime import datetime

import uvicorn
from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

from couchbase.cluster import Cluster
from couchbase.options import ClusterOptions
from couchbase.auth import PasswordAuthenticator
from couchbase.exceptions import CouchbaseException
import couchbase.search as search
from couchbase.options import SearchOptions
from couchbase.vector_search import VectorQuery, VectorSearch
from openai import OpenAI

# Load environment variables
load_dotenv()

# Initialize FastAPI app
app = FastAPI(title="Game of Life NFT Vector Search API", version="1.0.0")

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure this properly for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Pydantic models
class MintRequest(BaseModel):
    contract: str
    tokenId: int
    owner: str
    svg: str

class SimilarMintResponse(BaseModel):
    contract: str
    tokenId: int
    owner: str
    svg: str
    similarity_score: float

class SimilaritySearchRequest(BaseModel):
    svg: str
    limit: int = 5

class SimilaritySearchResponse(BaseModel):
    similar_mints: List[SimilarMintResponse]

class FavoriteRequest(BaseModel):
    contract: str
    tokenId: int
    user_address: str

class FavoriteResponse(BaseModel):
    contract: str
    tokenId: int
    user_address: str
    favorited_at: str
    mint_data: dict

class ActivityEvent(BaseModel):
    type: str = "activity"
    kind: str
    owner: str
    tokenId: int
    ts: str

class ActivityResponse(BaseModel):
    activities: List[ActivityEvent]
    count: int

# Global variables for Couchbase connection
cluster = None
bucket = None
scope = None
collection = None
favorites_collection = None
activity_collection = None
openai_client = None

def get_couchbase_connection():
    """Initialize and return Couchbase connection"""
    global cluster, bucket, scope, collection, favorites_collection, activity_collection
    
    if cluster is None:
        try:
            # Couchbase connection
            endpoint = f"couchbases://{os.getenv('COUCHBASE_HOSTNAME')}?tls_verify=none"
            username = os.getenv('COUCHBASE_USERNAME')
            password = os.getenv('COUCHBASE_PASSWORD')
            bucket_name = os.getenv('COUCHBASE_BUCKET', 'nft-vectors')
            scope_name = os.getenv('COUCHBASE_SCOPE', 'gameoflife')
            collection_name = os.getenv('COUCHBASE_COLLECTION', 'mints')
            favorites_collection_name = os.getenv('COUCHBASE_FAVORITES_COLLECTION', 'favorites')
            activity_collection_name = os.getenv('COUCHBASE_ACTIVITY_COLLECTION', 'activity')
            
            # Connect to cluster
            cluster = Cluster.connect(
                endpoint,
                ClusterOptions.clusterOptions(username, password).environment(lambda env: env.applyProfile("wan-development"))
            )
            
            # Get bucket and scope
            bucket = cluster.bucket(bucket_name)
            bucket.waitUntilReady(10)
            scope = bucket.scope(scope_name)
            collection = scope.collection(collection_name)
            favorites_collection = scope.collection(favorites_collection_name)
            activity_collection = scope.collection(activity_collection_name)
            
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to connect to Couchbase: {str(e)}")
    
    return cluster, bucket, scope, collection, favorites_collection, activity_collection

def get_openai_client():
    """Initialize and return OpenAI client"""
    global openai_client
    
    if openai_client is None:
        api_key = os.getenv('OPENAI_API_KEY')
        if not api_key:
            raise HTTPException(status_code=500, detail="OpenAI API key not configured")
        openai_client = OpenAI(api_key=api_key)
    
    return openai_client

def svg_to_vector(svg_content: str) -> List[float]:
    """Convert SVG content to vector embedding using OpenAI"""
    try:
        client = get_openai_client()
        
        # Use the SVG content as input for embedding
        response = client.embeddings.create(
            input=svg_content,
            model="text-embedding-ada-002"
        )
        
        return response.data[0].embedding
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to generate vector embedding: {str(e)}")

def create_activity_event(kind: str, owner: str, tokenId: int) -> dict:
    """Create an activity event with 24-hour TTL"""
    activity_doc = {
        "type": "activity",
        "kind": kind,
        "owner": owner,
        "tokenId": tokenId,
        "ts": datetime.utcnow().isoformat()
    }
    return activity_doc

@app.on_event("startup")
async def startup_event():
    """Initialize connections on startup"""
    try:
        get_couchbase_connection()
        get_openai_client()
        print("✅ Backend initialized successfully")
    except Exception as e:
        print(f"❌ Failed to initialize backend: {e}")

@app.get("/")
async def root():
    """Health check endpoint"""
    return {"message": "Game of Life NFT Vector Search API", "status": "healthy"}

@app.get("/health")
async def health_check():
    """Detailed health check"""
    try:
        _, _, _, _ = get_couchbase_connection()
        return {"status": "healthy", "couchbase": "connected", "openai": "configured"}
    except Exception as e:
        return {"status": "unhealthy", "error": str(e)}

@app.post("/mints")
async def store_mint(mint_request: MintRequest):
    """Store a new mint with its vector embedding"""
    try:
        _, _, scope, collection, _, activity_collection = get_couchbase_connection()
        
        # Generate vector embedding from SVG
        vector_embedding = svg_to_vector(mint_request.svg)
        
        # Create document ID
        doc_id = f"{mint_request.contract}_{mint_request.tokenId}"
        
        # Prepare document
        mint_doc = {
            "contract": mint_request.contract,
            "tokenId": mint_request.tokenId,
            "owner": mint_request.owner,
            "svg": mint_request.svg,
            "tokenURI": mint_request.svg,  # Cache the tokenURI for faster access
            "vector_embedding": vector_embedding,
            "created_at": datetime.utcnow().isoformat(),
            "type": "mint"
        }
        
        # Store in Couchbase
        collection.upsert(doc_id, mint_doc)
        
        # Create activity event with 24-hour TTL
        try:
            activity_doc = create_activity_event(
                kind="mint",
                owner=mint_request.owner,
                tokenId=mint_request.tokenId
            )
            activity_doc_id = f"activity_{mint_request.owner}_{mint_request.tokenId}_{int(datetime.utcnow().timestamp())}"
            
            # Store activity with TTL (24 hours = 86400 seconds)
            from couchbase.options import UpsertOptions
            activity_collection.upsert(
                activity_doc_id, 
                activity_doc, 
                UpsertOptions(expiry=86400)
            )
            print(f"✅ Created activity event: {activity_doc_id}")
        except Exception as activity_error:
            print(f"⚠️ Failed to create activity event: {activity_error}")
            # Don't fail the main operation if activity creation fails
        
        return {
            "message": "Mint stored successfully",
            "doc_id": doc_id,
            "vector_dimensions": len(vector_embedding)
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to store mint: {str(e)}")

@app.post("/search/similar", response_model=SimilaritySearchResponse)
async def find_similar_mints(search_request: SimilaritySearchRequest):
    """Find similar mints based on SVG vector similarity"""
    try:
        _, _, scope, _ = get_couchbase_connection()
        
        # Generate vector embedding from input SVG
        query_vector = svg_to_vector(search_request.svg)
        
        # Create vector search query
        vector_query = VectorQuery(
            "vector_embedding", 
            query_vector, 
            num_candidates=search_request.limit * 2  # Get more candidates for better results
        )
        
        search_request_obj = search.SearchRequest.create(
            search.MatchNoneQuery()
        ).with_vector_search(
            VectorSearch.from_vector_query(vector_query)
        )
        
        # Execute search
        search_index = "nft-vectors-index"  # This should match your Couchbase search index
        result = scope.search(
            search_index, 
            search_request_obj,
            SearchOptions(
                limit=search_request.limit,
                fields=["contract", "tokenId", "owner", "svg"]
            )
        )
        
        # Process results
        similar_mints = []
        for row in result.rows():
            fields = row.fields_as(dict)
            similar_mints.append(SimilarMintResponse(
                contract=fields.get("contract", ""),
                tokenId=fields.get("tokenId", 0),
                owner=fields.get("owner", ""),
                svg=fields.get("svg", ""),
                similarity_score=row.score
            ))
        
        return SimilaritySearchResponse(similar_mints=similar_mints)
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to search similar mints: {str(e)}")

@app.get("/mints/{contract}/{token_id}")
async def get_mint(contract: str, token_id: int):
    """Get a specific mint by contract and token ID"""
    try:
        _, _, _, collection = get_couchbase_connection()
        
        doc_id = f"{contract}_{token_id}"
        result = collection.get(doc_id)
        
        if result:
            return result.content_as[dict]
        else:
            raise HTTPException(status_code=404, detail="Mint not found")
            
    except Exception as e:
        if "not found" in str(e).lower():
            raise HTTPException(status_code=404, detail="Mint not found")
        raise HTTPException(status_code=500, detail=f"Failed to get mint: {str(e)}")

@app.get("/mints/{contract}/{token_id}/uri")
async def get_cached_token_uri(contract: str, token_id: int):
    """Get cached tokenURI for faster gallery loading"""
    try:
        _, _, _, collection = get_couchbase_connection()
        
        doc_id = f"{contract}_{token_id}"
        result = collection.get(doc_id)
        
        if result:
            mint_data = result.content_as[dict]
            # Return the cached tokenURI, fallback to svg if tokenURI not found
            token_uri = mint_data.get("tokenURI") or mint_data.get("svg")
            if token_uri:
                return {"tokenURI": token_uri}
            else:
                raise HTTPException(status_code=404, detail="TokenURI not found in cache")
        else:
            raise HTTPException(status_code=404, detail="Mint not found")
            
    except Exception as e:
        if "not found" in str(e).lower():
            raise HTTPException(status_code=404, detail="Mint not found")
        raise HTTPException(status_code=500, detail=f"Failed to get cached tokenURI: {str(e)}")

@app.get("/mints/owner/{owner}")
async def get_mints_by_owner(owner: str, limit: int = 10):
    """Get all mints by a specific owner"""
    try:
        _, _, scope, _ = get_couchbase_connection()
        
        # Create a simple query to find mints by owner
        query = f"SELECT * FROM `{os.getenv('COUCHBASE_BUCKET', 'nft-vectors')}`.{os.getenv('COUCHBASE_SCOPE', 'gameoflife')}.{os.getenv('COUCHBASE_COLLECTION', 'mints')} WHERE owner = '{owner}' LIMIT {limit}"
        
        result = scope.query(query)
        
        mints = []
        for row in result.rows():
            mints.append(row)
        
        return {"mints": mints, "count": len(mints)}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get mints by owner: {str(e)}")

@app.post("/favorites", response_model=FavoriteResponse)
async def add_favorite(favorite_request: FavoriteRequest):
    """Add a mint to user's favorites"""
    try:
        _, _, _, collection, favorites_collection = get_couchbase_connection()
        
        # First, get the mint data
        mint_doc_id = f"{favorite_request.contract}_{favorite_request.tokenId}"
        mint_result = collection.get(mint_doc_id)
        
        if not mint_result:
            raise HTTPException(status_code=404, detail="Mint not found")
        
        mint_data = mint_result.content_as[dict]
        
        # Create favorite document
        favorite_doc_id = f"{favorite_request.user_address}_{favorite_request.contract}_{favorite_request.tokenId}"
        favorite_doc = {
            "contract": favorite_request.contract,
            "tokenId": favorite_request.tokenId,
            "user_address": favorite_request.user_address,
            "favorited_at": datetime.utcnow().isoformat(),
            "mint_data": mint_data,
            "type": "favorite"
        }
        
        # Store in favorites collection
        favorites_collection.upsert(favorite_doc_id, favorite_doc)
        
        return FavoriteResponse(
            contract=favorite_request.contract,
            tokenId=favorite_request.tokenId,
            user_address=favorite_request.user_address,
            favorited_at=favorite_doc["favorited_at"],
            mint_data=mint_data
        )
        
    except Exception as e:
        if "not found" in str(e).lower():
            raise HTTPException(status_code=404, detail="Mint not found")
        raise HTTPException(status_code=500, detail=f"Failed to add favorite: {str(e)}")

@app.delete("/favorites/{user_address}/{contract}/{token_id}")
async def remove_favorite(user_address: str, contract: str, token_id: int):
    """Remove a mint from user's favorites"""
    try:
        _, _, _, _, favorites_collection = get_couchbase_connection()
        
        favorite_doc_id = f"{user_address}_{contract}_{token_id}"
        
        try:
            favorites_collection.remove(favorite_doc_id)
            return {"message": "Favorite removed successfully"}
        except Exception as e:
            if "not found" in str(e).lower():
                raise HTTPException(status_code=404, detail="Favorite not found")
            raise e
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to remove favorite: {str(e)}")

@app.get("/favorites/{user_address}")
async def get_user_favorites(user_address: str, limit: int = 50):
    """Get all favorites for a user"""
    try:
        _, _, scope, _, _ = get_couchbase_connection()
        
        # Query favorites by user address
        query = f"SELECT * FROM `{os.getenv('COUCHBASE_BUCKET', 'nft-vectors')}`.{os.getenv('COUCHBASE_SCOPE', 'gameoflife')}.{os.getenv('COUCHBASE_FAVORITES_COLLECTION', 'favorites')} WHERE user_address = '{user_address}' ORDER BY favorited_at DESC LIMIT {limit}"
        
        result = scope.query(query)
        
        favorites = []
        for row in result.rows():
            favorites.append(row)
        
        return {"favorites": favorites, "count": len(favorites)}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get user favorites: {str(e)}")

@app.get("/favorites/{user_address}/{contract}/{token_id}")
async def check_favorite(user_address: str, contract: str, token_id: int):
    """Check if a mint is favorited by user"""
    try:
        _, _, _, _, favorites_collection = get_couchbase_connection()
        
        favorite_doc_id = f"{user_address}_{contract}_{token_id}"
        
        try:
            result = favorites_collection.get(favorite_doc_id)
            return {"is_favorited": True, "favorited_at": result.content_as[dict]["favorited_at"]}
        except Exception as e:
            if "not found" in str(e).lower():
                return {"is_favorited": False}
            raise e
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to check favorite: {str(e)}")

@app.get("/activity", response_model=ActivityResponse)
async def get_activity(limit: int = 10):
    """Get recent activity events"""
    try:
        _, _, scope, _, _, activity_collection = get_couchbase_connection()
        
        # Query activity events, ordered by timestamp (most recent first)
        query = f"SELECT * FROM `{os.getenv('COUCHBASE_BUCKET', 'nft-vectors')}`.{os.getenv('COUCHBASE_SCOPE', 'gameoflife')}.{os.getenv('COUCHBASE_ACTIVITY_COLLECTION', 'activity')} WHERE type = 'activity' ORDER BY ts DESC LIMIT {limit}"
        
        result = scope.query(query)
        
        activities = []
        for row in result.rows():
            activity_data = row
            activities.append(ActivityEvent(
                type=activity_data.get("type", "activity"),
                kind=activity_data.get("kind", "unknown"),
                owner=activity_data.get("owner", ""),
                tokenId=activity_data.get("tokenId", 0),
                ts=activity_data.get("ts", "")
            ))
        
        return ActivityResponse(activities=activities, count=len(activities))
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get activity: {str(e)}")

if __name__ == "__main__":
    port = int(os.getenv("PORT", 8000))
    host = os.getenv("HOST", "0.0.0.0")
    
    uvicorn.run(
        "main:app",
        host=host,
        port=port,
        reload=True
    )
