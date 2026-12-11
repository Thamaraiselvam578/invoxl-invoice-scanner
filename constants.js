
export const BASE_URL = process.env.NODE_ENV === "development" ? process.env.NEXT_PUBLIC_LOCAL_SERVER_URL : process.env.NEXT_PUBLIC_LIVE_SERVER_URL
export const MEDIA_BASE_URL = BASE_URL + "/api" + "/media/"