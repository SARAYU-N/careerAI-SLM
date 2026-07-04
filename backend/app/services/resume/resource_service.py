# backend/app/services/resume/resource_service.py

import requests
import logging
from typing import List, Dict, Any
from app.services.resume.config import YOUTUBE_API_KEY

logger = logging.getLogger(__name__)

class ResourceService:
    @staticmethod
    def fetch_youtube_links(skill: str, max_results: int = 3) -> List[Dict[str, Any]]:
        if not YOUTUBE_API_KEY:
            logger.warning("YOUTUBE_API_KEY not configured. Returning empty list.")
            return []
            
        url = "https://www.googleapis.com/youtube/v3/search"
        params = {
            "part": "snippet",
            "q": f"{skill} full course tutorial",
            "key": YOUTUBE_API_KEY,
            "maxResults": max_results,
            "type": "video"
        }

        try:
            response = requests.get(url, params=params, timeout=10)
            data = response.json()
            
            if "error" in data:
                logger.error(f"YouTube API Error: {data['error']['message']}")
                return []

            videos = []
            for item in data.get("items", []):
                video_id = item["id"]["videoId"]
                snippet = item["snippet"]
                videos.append({
                    "title": snippet["title"],
                    "thumbnail": snippet["thumbnails"]["medium"]["url"],
                    "channel": snippet["channelTitle"],
                    "url": f"https://www.youtube.com/watch?v={video_id}",
                    "platform": "YouTube"
                })
            return videos
        except Exception as e:
            logger.error(f"Error fetching YouTube links: {str(e)}")
            return []

    @staticmethod
    def fetch_web_resources(skill: str) -> List[Dict[str, Any]]:
        """
        Dynamically suggest resources from GeeksforGeeks, W3Schools, Udemy, etc.
        In a real app, this would use a Search API (Google/Serper/Bing).
        For this implementation, we construct high-quality search-based links 
        and provide platform-specific thumbnails.
        """
        platforms = [
            {
                "name": "GeeksforGeeks",
                "base_url": "https://www.geeksforgeeks.org/",
                "search_url": "https://www.google.com/search?q=site:geeksforgeeks.org+",
                "thumbnail": "https://media.geeksforgeeks.org/wp-content/cdn-uploads/gfg_200X200-min.png"
            },
            {
                "name": "W3Schools",
                "base_url": "https://www.w3schools.com/",
                "search_url": "https://www.google.com/search?q=site:w3schools.com+",
                "thumbnail": "https://www.w3schools.com/whatis/img_w3schools.png"
            },
            {
                "name": "Udemy",
                "base_url": "https://www.udemy.com/",
                "search_url": "https://www.udemy.com/courses/search/?q=",
                "thumbnail": "https://www.udemy.com/static/images/v7/logo-udemy.svg"
            },
            {
                "name": "Coursera",
                "base_url": "https://www.coursera.org/",
                "search_url": "https://www.coursera.org/search?query=",
                "thumbnail": "https://upload.wikimedia.org/wikipedia/commons/9/97/Coursera-Logo_600x600.svg"
            }
        ]

        resources = []
        
        # Skill-based construction (Dynamic linking)
        # We can also use a simple mapping for most popular skills to be even more "accurate"
        skill_query = skill.replace(" ", "+")

        for p in platforms:
            link = f"{p['search_url']}{skill_query}"

            resources.append({
                "platform": p["name"],
                "title": f"Master {skill} on {p['name']}",
                "url": link,
                "thumbnail": p["thumbnail"],
                "description": f"Comprehensive guide and courses for {skill} at {p['name']}."
            })

        return resources

    @classmethod
    def get_all_resources(cls, skill: str) -> Dict[str, Any]:
        return {
            "youtube": cls.fetch_youtube_links(skill),
            "web": cls.fetch_web_resources(skill)
        }
