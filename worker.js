/**
 * Cloudflare Worker для HelloWorld.ai
 * Проксирует запросы к Google Gemini API
 */

const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash-latest:generateContent';
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json',
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Обработка CORS preflight запросов
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS_HEADERS });
    }

    // Проверяем, что это POST запрос к API
    if (request.method !== 'POST' || !url.pathname.endsWith('/')) {
      return new Response(JSON.stringify({
        error: 'Not Found',
        message: 'Use POST method to send requests to Gemini API'
      }), {
        status: 404,
        headers: CORS_HEADERS
      });
    }

    try {
      // Получаем API ключ из переменных окружения
      const apiKey = env.GEMINI_API_KEY;

      if (!apiKey) {
        throw new Error('GEMINI_API_KEY не настроен');
      }

      // Получаем тело запроса
      const body = await request.json();

      // Валидация запроса
      if (!body.contents || !Array.isArray(body.contents) || body.contents.length === 0) {
        throw new Error('Invalid request format. Expected contents array.');
      }

      // Подготавливаем запрос к Gemini API
      const geminiRequest = {
        contents: body.contents,
        generationConfig: {
          temperature: 0.7,
          topK: 40,
          topP: 0.95,
          maxOutputTokens: 2048,
        },
        safetySettings: [
          {
            category: 'HARM_CATEGORY_HARASSMENT',
            threshold: 'BLOCK_MEDIUM_AND_ABOVE'
          },
          {
            category: 'HARM_CATEGORY_HATE_SPEECH',
            threshold: 'BLOCK_MEDIUM_AND_ABOVE'
          },
          {
            category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
            threshold: 'BLOCK_MEDIUM_AND_ABOVE'
          },
          {
            category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
            threshold: 'BLOCK_MEDIUM_AND_ABOVE'
          }
        ]
      };

      // Делаем запрос к Gemini API
      const geminiResponse = await fetch(`${GEMINI_API_URL}?key=${apiKey}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(geminiRequest)
      });

      if (!geminiResponse.ok) {
        const errorText = await geminiResponse.text();
        console.error('Gemini API Error:', geminiResponse.status, errorText);

        throw new Error(`Gemini API error: ${geminiResponse.status} ${errorText}`);
      }

      const geminiData = await geminiResponse.json();

      // Проверяем ответ
      if (!geminiData.candidates || geminiData.candidates.length === 0) {
        throw new Error('No response from Gemini API');
      }

      // Возвращаем ответ в формате, ожидаемом клиентом
      return new Response(JSON.stringify(geminiData), {
        headers: CORS_HEADERS
      });

    } catch (error) {
      console.error('Worker error:', error);

      // Возвращаем ошибку в формате клиента
      return new Response(JSON.stringify({
        error: 'Internal Server Error',
        message: error.message,
        candidates: [{
          content: {
            parts: [{
              text: `Произошла ошибка при обработке запроса: ${error.message}. Пожалуйста, попробуйте еще раз.`
            }]
          },
          finishReason: 'ERROR'
        }]
      }), {
        status: 500,
        headers: CORS_HEADERS
      });
    }
  }
};

// Для развертывания на Cloudflare Workers:
// 1. Создайте Cloudflare Worker
// 2. Замените этот код в worker.js
// 3. Настройте переменную окружения GEMINI_API_KEY с вашим API ключом Gemini
// 4. Деплойте worker
// 5. Обновите URL в 1.html на ваш worker URL