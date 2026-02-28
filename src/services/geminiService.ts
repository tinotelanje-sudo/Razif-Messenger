import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function translateMessage(text: string, targetLanguage: string) {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Translate the following text to ${targetLanguage}: "${text}". Only return the translated text.`,
    });
    return response.text || text;
  } catch (error) {
    console.error("Translation error:", error);
    return text;
  }
}

export async function askChatbot(prompt: string, context: string = "") {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `You are RAZIF AI, a helpful assistant integrated into the RAZIF Messenger app. 
      Context: ${context}
      User: ${prompt}`,
    });
    return response.text || "I'm sorry, I couldn't process that.";
  } catch (error) {
    console.error("AI error:", error);
    return "RAZIF AI is currently offline.";
  }
}
