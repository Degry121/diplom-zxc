import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';

const API_URL = 'http://localhost:5000';
const RECAPTCHA_SITE_KEY = '6Ld84B0sAAAAAFOK3Yb6NExMYVRzKzcQpLpsgdQX';

export default function App() {
  const [token, setToken] = useState(null);
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [userName, setUserName] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [users, setUsers] = useState([]);
  const [texts, setTexts] = useState([]);
  const [recaptchaReady, setRecaptchaReady] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const script = document.createElement('script');
    script.src = `https://www.google.com/recaptcha/api.js?render=${RECAPTCHA_SITE_KEY}`;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      console.log('reCAPTCHA loaded');
      setRecaptchaReady(true);
    };
    script.onerror = () => {
      console.error('Failed to load reCAPTCHA');
    };
    document.head.appendChild(script);
  }, []);

  const generateRecaptchaToken = useCallback(async () => {
    if (!window.grecaptcha) {
      console.error('window.grecaptcha not available');
      return null;
    }

    if (!recaptchaReady) {
      console.error('reCAPTCHA not ready');
      return null;
    }

    try {
      const token = await window.grecaptcha.execute(RECAPTCHA_SITE_KEY, {
        action: 'login',
      });
      console.log('reCAPTCHA token generated:', token.substring(0, 20) + '...');
      return token;
    } catch (error) {
      console.error('reCAPTCHA token error:', error);
      return null;
    }
  }, [recaptchaReady]);

  const login = async () => {
    if (!usernameInput || !passwordInput) {
      alert('Заполните все поля');
      return;
    }

    if (!window.grecaptcha) {
      alert('reCAPTCHA не загружена. Обновите страницу.');
      return;
    }

    setLoading(true);

    try {
      const reCaptchaToken = await generateRecaptchaToken();

      if (!reCaptchaToken) {
        alert('Ошибка reCAPTCHA: не удалось получить токен');
        setLoading(false);
        return;
      }

      console.log('Sending login request...');

      const response = await axios.post(`${API_URL}/login`, {
        username: usernameInput,
        password: passwordInput,
        recaptchaToken: reCaptchaToken,
      });

      console.log('Login successful');

      setToken(response.data.token);
      setUserName(response.data.username);

      const payload = JSON.parse(atob(response.data.token.split('.')[1]));
      setIsAdmin(payload.isAdmin);

      setUsernameInput('');
      setPasswordInput('');
    } catch (error) {
      console.error('Login error details:', {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status,
      });

      const errorMsg = error.response?.data?.message || error.message || 'Неизвестная ошибка';
      alert('Ошибка входа: ' + errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const createUser = async () => {
    const newUsername = prompt('Введите имя нового пользователя');
    const newPassword = prompt('Введите пароль для нового пользователя');
    if (!newUsername || !newPassword) return;

    try {
      await axios.post(
        `${API_URL}/admin/create-user`,
        { username: newUsername, password: newPassword, isAdmin: false },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      alert('Пользователь создан');
      fetchUsersAndTexts();
    } catch (error) {
      console.error('Create user error:', error);
      alert('Ошибка при создании пользователя: ' + (error.response?.data?.message || error.message));
    }
  };

  const addText = async () => {
    if (!textInput.trim()) {
      alert('Текст не может быть пустым');
      return;
    }

    try {
      await axios.post(
        `${API_URL}/texts`,
        { text: textInput },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setTextInput('');
      alert('Текст добавлен');
    } catch (error) {
      console.error('Add text error:', error);
      alert('Ошибка при добавлении текста: ' + (error.response?.data?.message || error.message));
    }
  };

  const fetchUsersAndTexts = async () => {
    if (!isAdmin || !token) return;

    try {
      const response = await axios.get(`${API_URL}/admin/users`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setUsers(response.data.users);
      setTexts(response.data.texts);
    } catch (error) {
      console.error('Fetch error:', error);
      alert('Ошибка при загрузке данных');
    }
  };

  const deleteUser = async (id) => {
    if (!window.confirm('Удалить пользователя?')) return;

    try {
      await axios.delete(`${API_URL}/admin/users/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchUsersAndTexts();
    } catch (error) {
      console.error('Delete error:', error);
      alert('Ошибка при удалении пользователя');
    }
  };

  const logout = () => {
    setToken(null);
    setUserName('');
    setIsAdmin(false);
    setUsers([]);
    setTexts([]);
  };

  useEffect(() => {
    if (isAdmin && token) {
      fetchUsersAndTexts();
    }
  }, [isAdmin, token]);

  if (!token) {
    return (
      <div style={{
        padding: 20,
        maxWidth: 400,
        margin: 'auto',
        marginTop: 50,
        fontFamily: 'Arial, sans-serif',
      }}>
        <h2 style={{ textAlign: 'center', marginBottom: 30 }}>Вход в систему</h2>

        <div style={{ marginBottom: 15 }}>
          <label style={{ display: 'block', marginBottom: 5, fontWeight: 'bold', fontSize: 14 }}>
            Имя пользователя
          </label>
          <input
            type="text"
            placeholder="Введите имя пользователя"
            value={usernameInput}
            onChange={(e) => setUsernameInput(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && login()}
            style={{
              width: '100%',
              padding: 10,
              fontSize: 14,
              boxSizing: 'border-box',
              border: '1px solid #ddd',
              borderRadius: 4,
            }}
          />
        </div>

        <div style={{ marginBottom: 20 }}>
          <label style={{ display: 'block', marginBottom: 5, fontWeight: 'bold', fontSize: 14 }}>
            Пароль
          </label>
          <input
            type="password"
            placeholder="Введите пароль"
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && login()}
            style={{
              width: '100%',
              padding: 10,
              fontSize: 14,
              boxSizing: 'border-box',
              border: '1px solid #ddd',
              borderRadius: 4,
            }}
          />
        </div>

        <button
          onClick={login}
          disabled={!recaptchaReady || loading}
          style={{
            width: '100%',
            padding: 12,
            fontSize: 16,
            fontWeight: 'bold',
            backgroundColor: recaptchaReady && !loading ? '#007bff' : '#ccc',
            color: 'white',
            border: 'none',
            borderRadius: 4,
            cursor: recaptchaReady && !loading ? 'pointer' : 'not-allowed',
            transition: 'background-color 0.3s',
            marginBottom: 20,
          }}
        >
          {loading ? 'Загрузка...' : recaptchaReady ? 'Войти' : 'reCAPTCHA загружается...'}
        </button>

        <div style={{
          marginBottom: 20,
          padding: 15,
          backgroundColor: '#f0f8ff',
          borderRadius: 4,
          fontSize: 12,
          color: '#333',
          border: '1px solid #b3d9ff',
        }}>
          <p style={{ margin: 0, marginBottom: 10, fontWeight: 'bold' }}>
            Демо-учетные данные:
          </p>
          <p style={{ margin: 0, marginBottom: 5 }}>
            Логин: <code style={{ backgroundColor: '#e8f4f8', padding: '2px 6px', borderRadius: 3 }}>admin</code>
          </p>
          <p style={{ margin: 0 }}>
            Пароль: <code style={{ backgroundColor: '#e8f4f8', padding: '2px 6px', borderRadius: 3 }}>1234</code>
          </p>
        </div>

        <div style={{
          padding: 12,
          backgroundColor: '#fff3cd',
          borderRadius: 4,
          fontSize: 11,
          color: '#856404',
          border: '1px solid #ffc107',
          marginBottom: 15,
        }}>
          <p style={{ margin: 0, marginBottom: 5 }}>
            <strong>Статус:</strong> {recaptchaReady ? '✅ reCAPTCHA готова' : '⏳ reCAPTCHA загружается...'}
          </p>
        </div>

        <p style={{ fontSize: 10, color: '#999', marginTop: 15, textAlign: 'center', margin: 0 }}>
          This site is protected by reCAPTCHA and the Google<br />
          <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" style={{ color: '#666', textDecoration: 'none' }}>
            Privacy Policy
          </a>
          {' '}and{' '}
          <a href="https://policies.google.com/terms" target="_blank" rel="noopener noreferrer" style={{ color: '#666', textDecoration: 'none' }}>
            Terms of Service
          </a>
          {' '}apply.
        </p>
      </div>
    );
  }

  return (
    <div style={{
      padding: 20,
      maxWidth: 1000,
      margin: 'auto',
      fontFamily: 'Arial, sans-serif',
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 30,
        borderBottom: '2px solid #007bff',
        paddingBottom: 15,
      }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 28 }}>Управление текстами</h1>
          <p style={{ margin: '8px 0 0 0', color: '#666', fontSize: 14 }}>
            Добро пожаловать, <strong>{userName}</strong>
            {isAdmin && <span style={{ marginLeft: 10, color: '#ff6b6b' }}>👑 Администратор</span>}
          </p>
        </div>
        <button
          onClick={logout}
          style={{
            padding: '10px 20px',
            backgroundColor: '#dc3545',
            color: 'white',
            border: 'none',
            borderRadius: 4,
            cursor: 'pointer',
            fontSize: 14,
            fontWeight: 'bold',
          }}
        >
          Выход
        </button>
      </div>

      {!isAdmin && (
        <div style={{
          backgroundColor: '#f9f9f9',
          padding: 20,
          borderRadius: 8,
          marginBottom: 30,
          border: '1px solid #e0e0e0',
        }}>
          <h3 style={{ marginTop: 0, marginBottom: 15 }}>📝 Добавьте текст</h3>
          <textarea
            rows={8}
            placeholder="Напишите текст здесь... (максимум 5000 символов)"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            style={{
              width: '100%',
              marginBottom: 15,
              padding: 12,
              fontSize: 14,
              fontFamily: 'Arial, sans-serif',
              boxSizing: 'border-box',
              border: '1px solid #ddd',
              borderRadius: 4,
              resize: 'vertical',
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <small style={{ color: '#666' }}>
              {textInput.length} / 5000 символов
            </small>
            <button
              onClick={addText}
              style={{
                padding: '10px 20px',
                backgroundColor: '#28a745',
                color: 'white',
                border: 'none',
                borderRadius: 4,
                cursor: 'pointer',
                fontSize: 14,
                fontWeight: 'bold',
              }}
            >
              ✅ Добавить текст
            </button>
          </div>
        </div>
      )}

      {isAdmin && (
        <>
          <div style={{ marginBottom: 30 }}>
            <button
              onClick={createUser}
              style={{
                padding: '10px 20px',
                backgroundColor: '#007bff',
                color: 'white',
                border: 'none',
                borderRadius: 4,
                cursor: 'pointer',
                fontSize: 14,
                fontWeight: 'bold',
              }}
            >
              ➕ Создать пользователя
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 30 }}>
            <div style={{
              backgroundColor: '#f9f9f9',
              padding: 20,
              borderRadius: 8,
              border: '1px solid #e0e0e0',
            }}>
              <h3 style={{ marginTop: 0 }}>👥 Список пользователей ({users.length})</h3>
              <div style={{ maxHeight: 400, overflowY: 'auto', border: '1px solid #ddd', borderRadius: 4, backgroundColor: 'white' }}>
                {users.length > 0 ? (
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {users.map((u) => {
                      const currentUserId = token ? JSON.parse(atob(token.split('.')[1])).id : null;
                      return (
                        <li
                          key={u.id}
                          style={{
                            padding: 12,
                            borderBottom: '1px solid #eee',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <span>
                            {u.username} {u.is_admin ? <strong style={{ color: '#ff6b6b', marginLeft: 5 }}>👑 (Админ)</strong> : ''}
                          </span>
                          {u.id !== currentUserId && (
                            <button
                              onClick={() => deleteUser(u.id)}
                              style={{
                                padding: '5px 10px',
                                backgroundColor: '#dc3545',
                                color: 'white',
                                border: 'none',
                                borderRadius: 4,
                                cursor: 'pointer',
                                fontSize: 12,
                              }}
                            >
                              🗑️ Удалить
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p style={{ padding: 12, margin: 0, color: '#666' }}>Нет пользователей</p>
                )}
              </div>
            </div>

            <div style={{
              backgroundColor: '#f9f9f9',
              padding: 20,
              borderRadius: 8,
              border: '1px solid #e0e0e0',
            }}>
              <h3 style={{ marginTop: 0 }}>📊 Статистика</h3>
              <div style={{ padding: 15, backgroundColor: 'white', borderRadius: 4, border: '1px solid #ddd' }}>
                <p style={{ margin: 0, marginBottom: 10 }}>
                  <strong>👥 Всего пользователей:</strong> {users.length}
                </p>
                <p style={{ margin: 0, marginBottom: 10 }}>
                  <strong>📝 Всего текстов:</strong> {texts.length}
                </p>
                <p style={{ margin: 0, fontSize: 12, color: '#666' }}>
                  ✅ Система работает корректно
                </p>
              </div>
            </div>
          </div>

          <div style={{
            backgroundColor: '#f9f9f9',
            padding: 20,
            borderRadius: 8,
            border: '1px solid #e0e0e0',
          }}>
            <h3 style={{ marginTop: 0 }}>💬 Тексты всех пользователей ({texts.length})</h3>
            <div style={{ maxHeight: 500, overflowY: 'auto' }}>
              {texts.length > 0 ? (
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                  {texts.map((t) => (
                    <li
                      key={t.id}
                      style={{
                        padding: 15,
                        marginBottom: 12,
                        backgroundColor: 'white',
                        borderRadius: 4,
                        borderLeft: '4px solid #007bff',
                        border: '1px solid #ddd',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                        <strong style={{ color: '#007bff' }}>👤 Пользователь ID: {t.user_id}</strong>
                        <small style={{ color: '#999' }}>
                          🕐 {new Date(t.created_at).toLocaleString('ru-RU')}
                        </small>
                      </div>
                      <p style={{ margin: 0, color: '#333', lineHeight: 1.6 }}>
                        {t.text_content}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p style={{ padding: 15, margin: 0, color: '#666', textAlign: 'center' }}>
                  Нет текстов
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}