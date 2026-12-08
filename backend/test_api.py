
import os
import requests
from dotenv import load_dotenv

load_dotenv()

api_key = os.getenv("DATA_GOV_IN_API_KEY")

if not api_key:
    print("ERROR: API key not found in .env")
    raise SystemExit(1)

url = "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070"

params = {
    "api-key": api_key,
    "format": "json",
    "offset": 0,
    "limit": 10
}

print("Testing AgriFair government API...")

try:
    response = requests.get(
        url,
        params=params,
        timeout=(15, 90)
    )

    print("\nHTTP STATUS:", response.status_code)
    print("CONTENT TYPE:", response.headers.get("content-type"))
    print("RESPONSE BODY:")
    print(response.text[:2000])

except requests.exceptions.Timeout:
    print("ERROR: API request timed out.")

except requests.exceptions.RequestException as error:
    print("ERROR:", error)
