#!/usr/bin/env python3

import os
import json
import requests
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

def create_couchbase_index():
    """Create the vector search index in Couchbase"""
    
    # Couchbase connection details
    hostname = os.getenv('COUCHBASE_HOSTNAME')
    username = os.getenv('COUCHBASE_USERNAME')
    password = os.getenv('COUCHBASE_PASSWORD')
    bucket_name = os.getenv('COUCHBASE_BUCKET', 'nft-vectors')
    scope_name = os.getenv('COUCHBASE_SCOPE', 'gameoflife')
    collection_name = os.getenv('COUCHBASE_COLLECTION', 'mints')
    
    if not all([hostname, username, password]):
        print("❌ Missing required environment variables: COUCHBASE_HOSTNAME, COUCHBASE_USERNAME, COUCHBASE_PASSWORD")
        return False
    
    # Load index configuration
    with open('couchbase-index.json', 'r') as f:
        index_config = json.load(f)
    
    # Update index name with actual bucket name
    index_config['name'] = f"{bucket_name}.{bucket_name}-index"
    index_config['sourceName'] = bucket_name
    
    # Update the type mapping
    type_key = f"{scope_name}.{collection_name}"
    index_config['params']['mapping']['types'] = {
        type_key: index_config['params']['mapping']['types']['gameoflife.mints']
    }
    
    # Couchbase REST API endpoint for creating search index
    url = f"https://{hostname}:8094/api/index/{index_config['name']}"
    
    # Headers
    headers = {
        'Content-Type': 'application/json'
    }
    
    # Authentication
    auth = (username, password)
    
    try:
        # Check if index already exists
        response = requests.get(url, auth=auth, verify=False)
        if response.status_code == 200:
            print(f"✅ Index {index_config['name']} already exists")
            return True
        
        # Create the index
        print(f"Creating vector search index: {index_config['name']}")
        response = requests.put(url, json=index_config, auth=auth, verify=False)
        
        if response.status_code == 200:
            print(f"✅ Successfully created vector search index: {index_config['name']}")
            return True
        else:
            print(f"❌ Failed to create index: {response.status_code} - {response.text}")
            return False
            
    except Exception as e:
        print(f"❌ Error creating index: {e}")
        return False

def create_bucket_scope_collection():
    """Create bucket, scope, and collection if they don't exist"""
    
    hostname = os.getenv('COUCHBASE_HOSTNAME')
    username = os.getenv('COUCHBASE_USERNAME')
    password = os.getenv('COUCHBASE_PASSWORD')
    bucket_name = os.getenv('COUCHBASE_BUCKET', 'nft-vectors')
    scope_name = os.getenv('COUCHBASE_SCOPE', 'gameoflife')
    collection_name = os.getenv('COUCHBASE_COLLECTION', 'mints')
    
    print("📝 Note: Please create the following in Couchbase Capella:")
    print(f"   - Bucket: {bucket_name}")
    print(f"   - Scope: {scope_name}")
    print(f"   - Collection: {collection_name}")
    print("\nOr use the Couchbase SDK to create them programmatically.")

if __name__ == "__main__":
    print("🚀 Setting up Couchbase for NFT Vector Search")
    print("=" * 50)
    
    # Create bucket, scope, collection (manual step)
    create_bucket_scope_collection()
    
    # Create vector search index
    if create_couchbase_index():
        print("\n✅ Setup completed successfully!")
        print("\nNext steps:")
        print("1. Make sure your Couchbase cluster has the Search service enabled")
        print("2. Create the bucket, scope, and collection as mentioned above")
        print("3. Start the backend server: python main.py")
    else:
        print("\n❌ Setup failed. Please check your configuration and try again.")
