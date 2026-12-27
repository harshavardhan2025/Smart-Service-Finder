// Parse API response safely — falls back gracefully when backend returns empty or non-JSON
const safeJson = async (response) => {
  try {
    const text = await response.text();
    if (!text || !text.trim()) return {};
    return JSON.parse(text);
  } catch (err) {
    console.error("Non-JSON or empty response:", err.message);
    return { error: "Server is unreachable – please try again shortly." };
  }
};

export default safeJson;
