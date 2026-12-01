import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import Button from '../components/Button';
import { useDialog } from '../components/dialog/useDialog';
import { usePasswordReset } from '../hooks/usePasswordReset';
import AuthFrame, { CodeInput, Steps } from '../features/auth/AuthFrame';

const STEPS = ['인증 코드 받기', '코드 확인', '새 비밀번호'];
const STEP_INDEX = { request: 0, verify: 1, reset: 2 } as const;

const FindPassword = () => {
  const navigate = useNavigate();
  const { notify } = useDialog();
  const reset = usePasswordReset();
  const [userId, setUserId] = useState('');
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleRequest = (e: React.FormEvent) => {
    e.preventDefault();
    void reset.sendCode(userId, email);
  };

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    void reset.checkCode(userId);
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const message = await reset.savePassword(userId, newPassword, confirmPassword);
    if (!message) return;
    await notify({ title: '재설정 완료', message, tone: 'success' });
    navigate('/login');
  };

  return (
    <AuthFrame title="비밀번호 재설정" icon={<KeyRound size={20} />} sub="아이디와 가입할 때 등록한 이메일을 입력하면 인증 코드를 보내 드립니다."
      foot={<Link to="/login" className="ui-link">로그인으로 돌아가기</Link>}>
      <Steps steps={STEPS} current={STEP_INDEX[reset.step]} />
      {/* The ID is fixed once the code is accepted, because the new password goes to that account. */}
      <form onSubmit={handleRequest} className="auth-form">
        <label className="auth-field"><span>아이디</span>
          <input type="text" autoComplete="username" className="ui-input" readOnly={reset.step === 'reset'}
            value={userId} onChange={(e) => setUserId(e.target.value)} required /></label>
        <label className="auth-field"><span>이메일</span>
          <input type="email" autoComplete="email" className="ui-input" readOnly={reset.step === 'reset'}
            value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        {/* After the first code the resend sits beside 인증 코드 확인 (app-template design). */}
        {reset.step === 'request' && <Button type="submit" variant="primary" fullWidth disabled={reset.busy !== null}>
          {reset.busy === 'request' ? '보내는 중…' : '인증 코드 받기'}
        </Button>}
      </form>

      {reset.message && <p id="reset-result" role="status" className="auth-result">{reset.message}</p>}

      {reset.step === 'verify' && (
        <form onSubmit={handleVerify} className="auth-form">
          <CodeInput label="인증 코드 6자리" autoFocus describedBy={reset.message ? 'reset-result' : undefined} value={reset.code} onChange={reset.setCode} />
          <div className="auth-acts">
            <Button disabled={reset.busy !== null} onClick={() => void reset.sendCode(userId, email)}>
              {reset.busy === 'request' ? '보내는 중…' : '인증 코드 다시 받기'}
            </Button>
            <Button type="submit" variant="primary" disabled={reset.busy !== null}>
              {reset.busy === 'verify' ? '확인 중…' : '인증 코드 확인'}
            </Button>
          </div>
        </form>
      )}

      {reset.step === 'reset' && (
        <form onSubmit={handleReset} className="auth-form">
          <label className="auth-field"><span>새 비밀번호 (6자 이상)</span>
            <input type="password" autoComplete="new-password" className="ui-input" autoFocus aria-describedby={reset.message ? 'reset-result' : undefined}
              value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required /></label>
          <label className="auth-field"><span>새 비밀번호 확인</span>
            <input type="password" autoComplete="new-password" className="ui-input" value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)} required /></label>
          <Button type="submit" variant="primary" fullWidth disabled={reset.busy !== null}>
            {reset.busy === 'reset' ? '바꾸는 중…' : '비밀번호 재설정'}
          </Button>
        </form>
      )}

      <p className="auth-note text-center">이메일을 등록하지 않은 계정은 관리자에게 문의해 주세요.</p>
    </AuthFrame>
  );
};

export default FindPassword;
