import os
import json
import time
import hashlib
import requests
import xml.etree.ElementTree as ET
from flask import Flask, render_template, jsonify, request
from bs4 import BeautifulSoup

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data')
TWEETS_FILE = os.path.join(DATA_DIR, 'tweets.json')
CACHE_FILE = os.path.join(DATA_DIR, 'feed_cache.json')
CACHE_EXPIRY = 3600  # 1 hour cache duration unless forced refresh

# Ensure directories and database exist
os.makedirs(DATA_DIR, exist_ok=True)

if not os.path.exists(TWEETS_FILE):
    with open(TWEETS_FILE, 'w') as f:
        json.dump([], f)

def stable_hash(text):
    """Generate a stable MD5-based short hash for items."""
    return hashlib.md5(text.encode('utf-8')).hexdigest()[:8]

def get_feed_data(force_refresh=False):
    """Retrieve feed entries, using cache if fresh and not forced."""
    if not force_refresh and os.path.exists(CACHE_FILE):
        try:
            with open(CACHE_FILE, 'r') as f:
                cache = json.load(f)
            # Check if cache is still fresh
            if time.time() - cache.get('timestamp', 0) < CACHE_EXPIRY:
                return cache.get('entries', [])
        except Exception:
            pass

    # Fetch live feed
    try:
        response = requests.get(FEED_URL, headers={'User-Agent': 'Mozilla/5.0'}, timeout=10)
        if response.status_code != 200:
            raise Exception(f"Failed to fetch feed: Status {response.status_code}")
        
        root = ET.fromstring(response.content)
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        entries = []
        for entry_node in root.findall('atom:entry', ns):
            title = entry_node.find('atom:title', ns).text
            updated = entry_node.find('atom:updated', ns).text
            
            link_node = entry_node.find('atom:link', ns)
            link = ""
            if link_node is not None:
                link = link_node.attrib.get('href', '')
                
            content_node = entry_node.find('atom:content', ns)
            content_html = content_node.text if content_node is not None else ""
            
            soup = BeautifulSoup(content_html, 'html.parser')
            
            items = []
            current_type = None
            current_content = []
            
            # Group content elements by <h3> tags
            for child in soup.contents:
                if child.name == 'h3':
                    if current_type is not None:
                        desc = ''.join(str(c) for c in current_content).strip()
                        items.append({
                            'id': f"{updated.split('T')[0]}-{current_type.lower()}-{stable_hash(desc)}",
                            'type': current_type,
                            'description': desc
                        })
                    current_type = child.get_text().strip()
                    current_content = []
                else:
                    current_content.append(child)
                    
            # Add the final parsed item
            if current_type is not None:
                desc = ''.join(str(c) for c in current_content).strip()
                items.append({
                    'id': f"{updated.split('T')[0]}-{current_type.lower()}-{stable_hash(desc)}",
                    'type': current_type,
                    'description': desc
                })
                
            # Fallback if no <h3> tags were found but content exists
            if not items and content_html.strip():
                items.append({
                    'id': f"{updated.split('T')[0]}-update-{stable_hash(content_html)}",
                    'type': 'Update',
                    'description': content_html.strip()
                })
                
            entries.append({
                'date': title,
                'iso_date': updated,
                'link': link,
                'items': items
            })
            
        # Cache parsed entries
        with open(CACHE_FILE, 'w') as f:
            json.dump({
                'timestamp': time.time(),
                'entries': entries
            }, f)
            
        return entries
    except Exception as e:
        # If live fetch fails, fall back to cached data if it exists
        if os.path.exists(CACHE_FILE):
            try:
                with open(CACHE_FILE, 'r') as f:
                    cache = json.load(f)
                return cache.get('entries', [])
            except Exception:
                pass
        raise e

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def api_releases():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    try:
        entries = get_feed_data(force_refresh=force_refresh)
        return jsonify({'status': 'success', 'data': entries})
    except Exception as e:
        return jsonify({'status': 'error', 'message': str(e)}), 500

@app.route('/api/tweets', methods=['GET', 'POST', 'DELETE'])
def api_tweets():
    if request.method == 'POST':
        try:
            data = request.json
            item_id = data.get('item_id')
            tweet_text = data.get('text')
            release_date = data.get('release_date')
            item_type = data.get('item_type')
            
            if not item_id or not tweet_text:
                return jsonify({'status': 'error', 'message': 'Missing parameters'}), 400
                
            with open(TWEETS_FILE, 'r') as f:
                tweets = json.load(f)
                
            # Create a tweet record
            new_tweet = {
                'id': f"tweet-{int(time.time())}",
                'item_id': item_id,
                'text': tweet_text,
                'release_date': release_date,
                'item_type': item_type,
                'timestamp': time.time()
            }
            
            # Avoid duplicate logs for the same release item ID
            tweets = [t for t in tweets if t['item_id'] != item_id]
            tweets.append(new_tweet)
            
            # Sort tweets by timestamp descending
            tweets.sort(key=lambda x: x['timestamp'], reverse=True)
            
            with open(TWEETS_FILE, 'w') as f:
                json.dump(tweets, f, indent=2)
                
            return jsonify({'status': 'success', 'tweet': new_tweet})
        except Exception as e:
            return jsonify({'status': 'error', 'message': str(e)}), 500
    elif request.method == 'DELETE':
        try:
            with open(TWEETS_FILE, 'w') as f:
                json.dump([], f)
            return jsonify({'status': 'success', 'message': 'All tweets history cleared'})
        except Exception as e:
            return jsonify({'status': 'error', 'message': str(e)}), 500
    else:
        # GET history
        try:
            with open(TWEETS_FILE, 'r') as f:
                tweets = json.load(f)
            return jsonify({'status': 'success', 'data': tweets})
        except Exception as e:
            return jsonify({'status': 'error', 'message': str(e)}), 500

@app.route('/api/tweets/<tweet_id>', methods=['DELETE'])
def delete_tweet(tweet_id):
    try:
        with open(TWEETS_FILE, 'r') as f:
            tweets = json.load(f)
            
        # Filter out the deleted tweet
        filtered_tweets = [t for t in tweets if t['id'] != tweet_id]
        
        if len(filtered_tweets) == len(tweets):
            return jsonify({'status': 'error', 'message': 'Tweet not found'}), 404
            
        with open(TWEETS_FILE, 'w') as f:
            json.dump(filtered_tweets, f, indent=2)
            
        return jsonify({'status': 'success', 'message': f'Tweet {tweet_id} deleted successfully'})
    except Exception as e:
        return jsonify({'status': 'error', 'message': str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5001)
