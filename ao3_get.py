import os
import random
import time
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup
from supabase import create_client

from dotenv import load_dotenv
load_dotenv()

# 设置 Supabase 客户端（敏感信息使用环境变量）
SUPABASE_URL = os.environ.get("SUPABASE_URL", "https://eozxirbonzcpxykczoqv.supabase.co")
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
if not SUPABASE_KEY:
    raise ValueError("缺少 SUPABASE_SERVICE_ROLE_KEY 环境变量，无法初始化 Supabase 客户端。")

supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

# 定义 User-Agent，遵守 AO3 爬虫政策
USER_AGENT = os.environ.get("AO3_USER_AGENT")
if not USER_AGENT:
    raise ValueError("请在 AO3_USER_AGENT 环境变量中提供符合 AO3 规范的 User-Agent。")

HEADERS = {
    "User-Agent": USER_AGENT
}
BASE_URL = "https://archiveofourown.org"


def fetch_with_retries(url, *, max_attempts=3, timeout=20):
    """带重试和指数退避的请求"""
    for attempt in range(1, max_attempts + 1):
        try:
            response = requests.get(url, headers=HEADERS, timeout=timeout)
            if response.status_code == 429:
                wait = 5 * attempt
                print(f"请求 {url} 被限流，等待 {wait}s 后重试...")
                time.sleep(wait)
                continue
            response.raise_for_status()
            return response
        except requests.RequestException as exc:
            if attempt == max_attempts:
                print(f"请求 {url} 失败：{exc}")
                return None
            wait = 2 ** attempt
            print(f"请求 {url} 出错（第 {attempt} 次），{wait}s 后重试...")
            time.sleep(wait)

def get_work_links(tag_url, pages=1, delay=(3,6)):
    """从某个标签页抓取作品链接"""
    links = []
    for p in range(1, pages+1):
        url = f"{tag_url}?page={p}"
        r = fetch_with_retries(url)
        if not r:
            break
        soup = BeautifulSoup(r.text, "html.parser")
        for h4 in soup.select("h4.heading a"):
            href = h4.get("href")
            if href:
                links.append(urljoin(BASE_URL, href))
        time.sleep(random.uniform(*delay))
    return links

def parse_work_page(work_url, delay=(3,6)):
    """解析作品详情页的元数据"""
    if "/works/" not in work_url:
        print(f"跳过非作品链接：{work_url}")
        return None

    r = fetch_with_retries(work_url)
    if not r:
        return None
    soup = BeautifulSoup(r.text, "html.parser")
    title_tag = soup.select_one("h2.title")
    title = title_tag.get_text(strip=True) if title_tag else ""
    
    author_tag = soup.select_one("a[rel='author']")
    author = author_tag.get_text(strip=True) if author_tag else ""
    author_url = urljoin(BASE_URL, author_tag['href']) if author_tag else None
    
    summary_tag = soup.select_one("div.summary blockquote")
    summary = summary_tag.get_text("\n", strip=True) if summary_tag else ""
    
    tags = [tag.get_text(strip=True) for tag in soup.select("dd.tags a.tag")]
    fandoms = [fandom.get_text(strip=True) for fandom in soup.select("h5.fandoms a")]
    
    word_count = None
    meta = {}
    for dl in soup.select("dl.work.meta"):
        for dt, dd in zip(dl.select("dt"), dl.select("dd")):
            key = dt.get_text(strip=True).lower().rstrip(":")
            val = dd.get_text(" ", strip=True)
            meta[key] = val
    if 'words' in meta:
        try:
            word_count = int(''.join(filter(str.isdigit, meta['words'])))
        except:
            word_count = None
    
    try:
        ao3_id = work_url.split("/works/")[1]
    except IndexError:
        print(f"无法解析作品 ID：{work_url}")
        return None
    
    time.sleep(random.uniform(*delay))
    return {
        "ao3_id": ao3_id,
        "title": title,
        "author": author,
        "author_url": author_url,
        "summary": summary,
        "tags": tags,
        "fandoms": fandoms,
        "word_count": word_count,
        "ao3_url": work_url
    }

def upsert_author(name, author_url):
    """检查作者是否已存在，如果不存在则插入新作者"""
    if not name:
        return None
    res = supabase.table("authors").select("*").eq("name", name).limit(1).execute()
    if res.data:
        return res.data[0]['id']
    r = supabase.table("authors").insert({"name": name, "ao3_profile_url": author_url}).execute()
    return r.data[0]['id']

def save_to_supabase(data):
    """将抓取到的数据插入 Supabase"""
    for row in data:
        author_id = upsert_author(row.get('author'), row.get('author_url'))
        fandom_value = row.get('fandoms') or []
        tags_value = row.get('tags') or []
        payload = {
            "ao3_id": row['ao3_id'],
            "title": row['title'],
            "author_id": author_id,
            "summary": row['summary'],
            "tags": tags_value,
            "fandom": fandom_value,
            "word_count": row['word_count'],
            "ao3_url": row['ao3_url']
        }
        supabase.table("fanfics").upsert(payload, on_conflict="ao3_id").execute()
        print(f"写入：{row['title']}")

if __name__ == "__main__":
    # 从某个标签抓取作品
    start_url = "https://archiveofourown.org/tags/Dong%20Qing*s*Zhou%20Tao%20(Host)/works"
    links = get_work_links(start_url, pages=3)
    data = []
    for link in links:
        print(f"解析：{link}")
        work_data = parse_work_page(link)
        if work_data:
            data.append(work_data)
    
    # 保存到 Supabase
    if data:
        save_to_supabase(data)
        print("数据保存完毕！")
