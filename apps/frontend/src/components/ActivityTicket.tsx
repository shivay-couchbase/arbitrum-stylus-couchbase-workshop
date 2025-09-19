import React, { useState, useEffect, useCallback } from 'react';
import { vectorSearchService, ActivityEvent } from '../services/vectorSearchService';

const ActivityTicket: React.FC = () => {
  const [activities, setActivities] = useState<ActivityEvent[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  const fetchActivities = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const result = await vectorSearchService.getActivity(10);
      setActivities(result.activities);
    } catch (error) {
      console.error('[ActivityTicket] Error fetching activities:', error);
      setError('Failed to load activity feed');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Fetch activities on mount and set up polling
  useEffect(() => {
    fetchActivities();
    
    // Poll every 5 seconds for new activities
    const interval = setInterval(fetchActivities, 5000);
    
    return () => clearInterval(interval);
  }, [fetchActivities]);

  const formatTimeAgo = (timestamp: string): string => {
    const now = new Date();
    const activityTime = new Date(timestamp);
    const diffInSeconds = Math.floor((now.getTime() - activityTime.getTime()) / 1000);
    
    if (diffInSeconds < 60) {
      return `${diffInSeconds}s ago`;
    } else if (diffInSeconds < 3600) {
      const minutes = Math.floor(diffInSeconds / 60);
      return `${minutes}m ago`;
    } else if (diffInSeconds < 86400) {
      const hours = Math.floor(diffInSeconds / 3600);
      return `${hours}h ago`;
    } else {
      const days = Math.floor(diffInSeconds / 86400);
      return `${days}d ago`;
    }
  };

  const formatAddress = (address: string): string => {
    if (!address) return 'Unknown';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const getActivityIcon = (kind: string): string => {
    switch (kind) {
      case 'mint':
        return '🟢';
      case 'favorite':
        return '⭐';
      case 'transfer':
        return '🔄';
      default:
        return '📝';
    }
  };

  const getActivityText = (activity: ActivityEvent): string => {
    switch (activity.kind) {
      case 'mint':
        return `minted Token #${activity.tokenId}`;
      case 'favorite':
        return `favorited Token #${activity.tokenId}`;
      case 'transfer':
        return `transferred Token #${activity.tokenId}`;
      default:
        return `performed ${activity.kind} on Token #${activity.tokenId}`;
    }
  };

  if (error) {
    return (
      <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
        <h3 className="text-lg font-semibold text-white mb-2">Activity Feed</h3>
        <p className="text-red-400 text-sm">{error}</p>
      </div>
    );
  }

  return (
    <div className="bg-gray-800 rounded-lg border border-gray-700">
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full p-4 text-left flex items-center justify-between hover:bg-gray-700 transition-colors"
      >
        <div className="flex items-center space-x-2">
          <span className="text-lg">📊</span>
          <h3 className="text-lg font-semibold text-white">Activity Feed</h3>
          {activities.length > 0 && (
            <span className="bg-blue-600 text-white text-xs px-2 py-1 rounded-full">
              {activities.length}
            </span>
          )}
        </div>
        <span className={`text-gray-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`}>
          ▼
        </span>
      </button>

      {isExpanded && (
        <div className="border-t border-gray-700">
          {isLoading ? (
            <div className="p-4 text-center text-gray-400">
              <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-white"></div>
              <p className="mt-2">Loading activities...</p>
            </div>
          ) : activities.length > 0 ? (
            <div className="max-h-96 overflow-y-auto">
              {activities.map((activity, index) => (
                <div
                  key={`${activity.owner}-${activity.tokenId}-${activity.ts}-${index}`}
                  className="p-3 border-b border-gray-700 last:border-b-0 hover:bg-gray-700 transition-colors"
                >
                  <div className="flex items-start space-x-3">
                    <span className="text-lg flex-shrink-0">
                      {getActivityIcon(activity.kind)}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center space-x-2">
                        <span className="text-blue-400 font-mono text-sm">
                          {formatAddress(activity.owner)}
                        </span>
                        <span className="text-gray-300 text-sm">
                          {getActivityText(activity)}
                        </span>
                      </div>
                      <div className="text-gray-500 text-xs mt-1">
                        {formatTimeAgo(activity.ts)}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 text-center text-gray-400">
              <p>No recent activity</p>
              <p className="text-sm mt-1">Mint some NFTs to see activity here!</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ActivityTicket;
