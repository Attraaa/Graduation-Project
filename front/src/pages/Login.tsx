import React, { useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import Button from '../components/Button';
import { loginUser } from '../utils/authStore';
import { useDialog } from '../components/dialog/useDialog';
import { useSubmission } from '../hooks/useSubmission';
import AuthFrame from '../features/auth/AuthFrame';

const Login = () => {
  const navigate = useNavigate();
  const { notify } = useDialog();
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const { busy: submitting, run } = useSubmission();
  const passwordInput = useRef<HTMLInputElement>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    await run(async signal => {
      setLoginError('');
      const result = await loginUser(userId, password, signal);
      if (signal.aborted) return;
      if (!result.ok) {
        setLoginError(result.message);
        await notify({ title: '로그인 실패', message: result.message, tone: 'warning' });
        if (!signal.aborted) passwordInput.current?.focus();
        return;
      }
      navigate('/dashboard');
    });
  };

  return (
    // App-template card with the logo band (2026-12-01); the sign-up link at the bottom as in the Slack design.
    <AuthFrame title="Moti" hero sub="AI 기반 VDT 증후군 교정 프로그램"
      foot={<>Moti가 처음인가요? <Link to="/register" className="ui-link">회원가입</Link></>}>
      <form onSubmit={handleLogin} className="auth-form">
        <label className="auth-field"><span>아이디</span><input type="text" autoComplete="username" aria-describedby={loginError ? 'login-error' : undefined}
          className="ui-input" value={userId} onChange={(e) => setUserId(e.target.value)} required /></label>
        <label className="auth-field"><span>비밀번호</span><input type="password" ref={passwordInput} autoComplete="current-password"
          aria-describedby={loginError ? 'login-error' : undefined} className="ui-input" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {loginError && <p id="login-error" className="sr-only">{loginError}</p>}
        <Button type="submit" variant="primary" fullWidth disabled={submitting}>시작하기</Button>
        <div className="auth-links">
          <Link to="/find-id" className="ui-link">아이디 찾기</Link>
          <span aria-hidden="true" className="text-border-strong">|</span>
          <Link to="/find-password" className="ui-link">비밀번호 재설정</Link>
        </div>
      </form>
    </AuthFrame>
  );
};

export default Login;
