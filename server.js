// server.js - Proxy API untuk TipJar (IMPROVED)
const express = require('express');
const axios = require('axios');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Cache untuk performance
const cache = new Map();
const CACHE_DURATION = 5 * 60 * 1000; // 5 menit

// Helper function untuk clean cache
function cleanCache() {
    const now = Date.now();
    for (const [key, value] of cache.entries()) {
        if (now - value.timestamp > CACHE_DURATION) {
            cache.delete(key);
        }
    }
}

// Fungsi untuk fetch gamepass dari Roblox API (IMPROVED)
async function fetchUserGamepasses(userId) {
    const cacheKey = `gamepasses_${userId}`;
    const cached = cache.get(cacheKey);
    
    // Check cache dulu
    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
        console.log(`📋 Using cached data for user ${userId}`);
        return cached.data;
    }
    
    console.log(`🌐 Fetching gamepasses for user: ${userId}`);
    let gamepasses = [];
    
    try {
        // Method 1: Coba ambil dari katalog gamepass user
        try {
            const catalogResponse = await axios.get(
                `https://catalog.roblox.com/v1/search/items?category=GamePass&creatorTargetId=${userId}&limit=50`,
                {
                    timeout: 8000,
                    headers: {
                        'User-Agent': 'TipJar-Proxy/1.0',
                        'Accept': 'application/json'
                    }
                }
            );
            
            if (catalogResponse.data && catalogResponse.data.data) {
                for (const item of catalogResponse.data.data) {
                    if (item.itemType === 'GamePass') {
                        gamepasses.push({
                            id: item.id,
                            name: item.name || `Gamepass ${item.id}`,
                            price: item.price || 25,
                            icon: item.thumbnail ? item.thumbnail.imageUrl : 
                                  "https://assetgame.roblox.com/Thumbs/Asset.ashx?width=150&height=150&assetId=14713094449"
                        });
                    }
                }
            }
        } catch (catalogError) {
            console.log('⚠️ Catalog API failed:', catalogError.message);
        }
        
        // Method 2: Jika method 1 gagal, coba dari universes
        if (gamepasses.length === 0) {
            try {
                const universesResponse = await axios.get(
                    `https://develop.roblox.com/v2/users/${userId}/universes?isArchived=false&limit=10`,
                    {
                        timeout: 8000,
                        headers: {
                            'User-Agent': 'TipJar-Proxy/1.0'
                        }
                    }
                );
                
                if (universesResponse.data && universesResponse.data.data) {
                    for (const universe of universesResponse.data.data) {
                        try {
                            const gamepassResponse = await axios.get(
                                `https://games.roblox.com/v1/games/${universe.rootPlace.id}/game-passes?limit=20`,
                                {
                                    timeout: 5000,
                                    headers: {
                                        'User-Agent': 'TipJar-Proxy/1.0'
                                    }
                                }
                            );
                            
                            if (gamepassResponse.data && gamepassResponse.data.data) {
                                for (const gamepass of gamepassResponse.data.data) {
                                    gamepasses.push({
                                        id: gamepass.id,
                                        name: gamepass.name || `Gamepass ${gamepass.id}`,
                                        price: gamepass.price || 25,
                                        icon: gamepass.iconImageAssetId ? 
                                              `https://assetgame.roblox.com/Thumbs/Asset.ashx?width=150&height=150&assetId=${gamepass.iconImageAssetId}` : 
                                              "https://assetgame.roblox.com/Thumbs/Asset.ashx?width=150&height=150&assetId=14713094449"
                                    });
                                }
                            }
                        } catch (gamepassError) {
                            console.log(`⚠️ Failed to fetch gamepasses for game ${universe.rootPlace.id}:`, gamepassError.message);
                        }
                    }
                }
            } catch (universeError) {
                console.log('⚠️ Universe API failed:', universeError.message);
            }
        }
        
        // Method 3: Fallback dengan user info untuk nama yang lebih personal
        if (gamepasses.length === 0) {
            let displayName = "Player";
            let userName = "player";
            
            try {
                const userResponse = await axios.get(
                    `https://users.roblox.com/v1/users/${userId}`,
                    {
                        timeout: 3000,
                        headers: {
                            'User-Agent': 'TipJar-Proxy/1.0'
                        }
                    }
                );
                
                if (userResponse.data) {
                    displayName = userResponse.data.displayName || userResponse.data.name || "Player";
                    userName = userResponse.data.name || "player";
                }
            } catch (userError) {
                console.log('⚠️ User info fetch failed:', userError.message);
            }
            
            // Generate fallback gamepasses dengan nama user
            gamepasses = [
                {
                    id: parseInt(`${userId}001`),
                    name: `Support ${displayName}`,
                    price: 25,
                    icon: "https://assetgame.roblox.com/Thumbs/Asset.ashx?width=150&height=150&assetId=14713094449"
                },
                {
                    id: parseInt(`${userId}002`),
                    name: `Premium Support for ${displayName}`,
                    price: 50,
                    icon: "https://assetgame.roblox.com/Thumbs/Asset.ashx?width=150&height=150&assetId=14713094449"
                },
                {
                    id: parseInt(`${userId}003`),
                    name: `Ultimate Support for ${displayName}`,
                    price: 100,
                    icon: "https://assetgame.roblox.com/Thumbs/Asset.ashx?width=150&height=150&assetId=14713094449"
                },
                {
                    id: parseInt(`${userId}004`),
                    name: `VIP Support for ${displayName}`,
                    price: 200,
                    icon: "https://assetgame.roblox.com/Thumbs/Asset.ashx?width=150&height=150&assetId=14713094449"
                }
            ];
            
            console.log(`🔄 Using personalized fallback for ${displayName} (@${userName})`);
        }
        
        // Remove duplicates berdasarkan ID
        const uniqueGamepasses = [];
        const seenIds = new Set();
        
        for (const gp of gamepasses) {
            if (!seenIds.has(gp.id)) {
                seenIds.add(gp.id);
                uniqueGamepasses.push(gp);
            }
        }
        
        // Cache hasil
        cache.set(cacheKey, {
            data: uniqueGamepasses,
            timestamp: Date.now()
        });
        
        console.log(`✅ Found ${uniqueGamepasses.length} unique gamepasses for user ${userId}`);
        return uniqueGamepasses;
        
    } catch (error) {
        console.error('❌ Error fetching user gamepasses:', error.message);
        
        // Emergency fallback
        const emergencyGamepasses = [
            {
                id: parseInt(`${userId}001`),
                name: `Support This Player`,
                price: 25,
                icon: "https://assetgame.roblox.com/Thumbs/Asset.ashx?width=150&height=150&assetId=14713094449"
            },
            {
                id: parseInt(`${userId}002`),
                name: `Premium Support`, 
                price: 50,
                icon: "https://assetgame.roblox.com/Thumbs/Asset.ashx?width=150&height=150&assetId=14713094449"
            }
        ];
        
        console.log(`🆘 Using emergency fallback for user ${userId}`);
        return emergencyGamepasses;
    }
}

// Route: Health check
app.get('/', (req, res) => {
    res.json({
        status: 'OK',
        message: 'TipJar Proxy API is running!',
        version: '2.0',
        timestamp: new Date().toISOString(),
        cache_entries: cache.size,
        endpoints: [
            'GET /health',
            'GET /api/users/:userId/gamepasses',
            'GET /api/gamepasses/:gamepassId'
        ]
    });
});

app.get('/health', (req, res) => {
    res.json({
        status: 'OK',
        message: 'TipJar Proxy API is healthy!',
        version: '2.0',
        timestamp: new Date().toISOString(),
        cache_entries: cache.size,
        uptime: process.uptime()
    });
});

// Route: Get user gamepasses (IMPROVED)
app.get('/api/users/:userId/gamepasses', async (req, res) => {
    try {
        const userId = req.params.userId;
        
        // Validate user ID
        if (!userId || isNaN(userId) || parseInt(userId) <= 0) {
            return res.status(400).json({
                success: false,
                error: 'Invalid user ID',
                message: 'User ID must be a positive number'
            });
        }
        
        const numericUserId = parseInt(userId);
        console.log(`📡 API Request for user ${numericUserId} gamepasses`);
        
        const startTime = Date.now();
        const gamepasses = await fetchUserGamepasses(numericUserId);
        const fetchTime = Date.now() - startTime;
        
        res.json({
            success: true,
            userId: numericUserId,
            gamepasses: gamepasses,
            count: gamepasses.length,
            cached: cache.has(`gamepasses_${userId}`),
            fetchTime: `${fetchTime}ms`,
            timestamp: new Date().toISOString()
        });
        
        console.log(`✅ Returned ${gamepasses.length} gamepasses for user ${numericUserId} (${fetchTime}ms)`);
        
    } catch (error) {
        console.error('❌ Route error:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: error.message,
            timestamp: new Date().toISOString()
        });
    }
});

// Route: Get specific gamepass info
app.get('/api/gamepasses/:gamepassId', async (req, res) => {
    try {
        const gamepassId = req.params.gamepassId;
        
        if (!gamepassId || isNaN(gamepassId)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid gamepass ID'
            });
        }
        
        console.log(`📡 Fetching gamepass info for ID: ${gamepassId}`);
        
        try {
            const response = await axios.get(
                `https://apis.roblox.com/game-passes/v1/game-passes/${gamepassId}/product-info`,
                {
                    timeout: 5000,
                    headers: {
                        'User-Agent': 'TipJar-Proxy/1.0'
                    }
                }
            );
            
            res.json({
                success: true,
                gamepass: response.data,
                source: 'roblox_api'
            });
        } catch (apiError) {
            console.log(`⚠️ Gamepass API failed for ${gamepassId}:`, apiError.message);
            
            // Fallback response
            res.json({
                success: true,
                gamepass: {
                    id: parseInt(gamepassId),
                    name: `Gamepass ${gamepassId}`,
                    price: 25,
                    description: 'Support gamepass',
                    icon: "https://assetgame.roblox.com/Thumbs/Asset.ashx?width=150&height=150&assetId=14713094449"
                },
                source: 'fallback'
            });
        }
        
    } catch (error) {
        res.status(500).json({
            success: false,
            error: 'Failed to fetch gamepass details',
            message: error.message
        });
    }
});

// Route: Clear cache (untuk debugging)
app.post('/api/cache/clear', (req, res) => {
    const oldSize = cache.size;
    cache.clear();
    
    res.json({
        success: true,
        message: `Cleared ${oldSize} cache entries`,
        timestamp: new Date().toISOString()
    });
    
    console.log(`🧹 Cache cleared manually (${oldSize} entries removed)`);
});

// Route: Get cache stats
app.get('/api/cache/stats', (req, res) => {
    const stats = {
        total_entries: cache.size,
        entries: []
    };
    
    for (const [key, value] of cache.entries()) {
        stats.entries.push({
            key: key,
            age: Date.now() - value.timestamp,
            data_size: JSON.stringify(value.data).length
        });
    }
    
    res.json({
        success: true,
        cache_stats: stats,
        timestamp: new Date().toISOString()
    });
});

// Error handler
app.use((error, req, res, next) => {
    console.error('💥 Unhandled error:', error);
    res.status(500).json({
        success: false,
        error: 'Internal server error',
        message: 'Something went wrong'
    });
});

// Clean cache every 10 minutes
setInterval(cleanCache, 10 * 60 * 1000);

// Log startup info
app.listen(PORT, () => {
    console.log(`🚀 TipJar Proxy API v2.0 running on port ${PORT}`);
    console.log(`📝 Health check: http://localhost:${PORT}/health`);
    console.log(`🔧 Cache management: http://localhost:${PORT}/api/cache/stats`);
    console.log(`⚡ Ready to serve gamepass requests!`);
});

// Export untuk Vercel
module.exports = app;