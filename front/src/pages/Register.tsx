import React, { useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import Button from '../components/Button';
import { isDuplicateId, registerUser, requestEmailCode } from '../utils/authStore';
import { useDialog } from '../components/dialog/useDialog';
import { useSubmission } from '../hooks/useSubmission';
import AuthFrame, { CodeInput } from '../features/auth/AuthFrame';

const Register = () => {
  const navigate = useNavigate();
  const { notify } = useDialog();
  const { busy, run } = useSubmission();
  const [formData, setFormData] = useState({
    nickname: '',
    userId: '',
    email: '',
    code: '',
    password: '',
    confirmPassword: ''
  });
  const [idMessage, setIdMessage] = useState('');
  const latestId = useRef('');
  // The address the latest code was mailed to. Editing the email afterwards needs a new code.
  const [codeSentTo, setCodeSentTo] = useState('');
  const [emailNotice, setEmailNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const [sending, setSending] = useState(false);
  const codeSent = codeSentTo !== '' && codeSentTo === formData.email.trim();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = {...formData, [e.target.name]: e.target.value};
    setFormData(next);

    if (e.target.name === 'email') setEmailNotice(null);
    if (e.target.name === 'userId') {
      const value = e.target.value.trim();
      latestId.current = value;
      setIdMessage('');
      // Only the answer for the latest typed ID may update the message.
      if (value) void isDuplicateId(value).then(taken => {
        if (latestId.current === value) setIdMessage(taken ? '이미 사용 중인 아이디입니다.' : '사용 가능한 아이디입니다.');
      }).catch(() => {});
    }
  };

  const sendCode = async () => {
    const address = formData.email.trim();
    if (!address) {
      setEmailNotice({ text: '이메일을 먼저 입력해 주세요.', ok: false });
      return;
    }
    setSending(true);
    const result = await requestEmailCode(address);
    setSending(false);
    setEmailNotice({ text: result.message, ok: result.ok });
    if (result.ok) {
      setCodeSentTo(address);
      setFormData(current => ({ ...current, code: '' }));
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    await run(async signal => {
      if (!formData.nickname.trim() || !formData.userId.trim() || !formData.email.trim() || !formData.password || !formData.confirmPassword) {
        await notify({ title: '입력 확인', message: '닉네임, 아이디, 이메일, 비밀번호, 비밀번호 확인을 모두 입력해 주세요.', tone: 'warning' });
        return;
      }
      if(formData.password !== formData.confirmPassword) {
        await notify({ title: '비밀번호 확인', message: '비밀번호가 일치하지 않습니다.', tone: 'warning' });
        return;
      }
      if (!codeSent) {
        await notify({ title: '이메일 인증', message: '이메일 옆의 "인증 코드 받기"를 눌러 메일로 받은 코드를 입력해 주세요.', tone: 'warning' });
        return;
      }
      if (!/^\d{6}$/.test(formData.code.trim())) {
        await notify({ title: '인증 코드 확인', message: '메일로 받은 6자리 인증 코드를 입력해 주세요.', tone: 'warning' });
        return;
      }
      const result = await registerUser({
        username: formData.userId.trim(),
        nickname: formData.nickname.trim(),
        email: formData.email.trim(),
        code: formData.code.trim(),
        password: formData.password,
      }, signal);
      if (signal.aborted) return;
      await notify({ title: result.ok ? '가입 완료' : '가입 실패', message: result.message, tone: result.ok ? 'success' : 'warning' });
      if (result.ok && !signal.aborted) navigate('/login');
    });
  };

  return (
    <AuthFrame title="회원가입" icon={<UserPlus size={20} />} sub="Moti와 함께 건강한 습관을 만들어보세요!"
      foot={<Link to="/login" className="ui-link">이미 계정이 있으신가요? 로그인</Link>}>
      <form onSubmit={handleRegister} className="auth-form">
        <label className="auth-field"><span>닉네임</span><input type="text" name="nickname" autoComplete="nickname" className="ui-input"
          value={formData.nickname} onChange={handleChange} required /></label>
        {/* The ID check sits on the label line, so it appears without moving the fields below (2026-12-07). */}
        <div className="auth-field">
          <div className="auth-label">
            <label htmlFor="register-id">아이디</label>
            <p id="register-id-status" role="status" title={idMessage || undefined}
              className={`auth-msg ${idMessage.includes('가능') ? 'is-ok' : 'is-error'}`}>{idMessage}</p>
          </div>
          <input type="text" name="userId" id="register-id" autoComplete="username" aria-describedby={idMessage ? 'register-id-status' : undefined}
            className="ui-input" value={formData.userId} onChange={handleChange} required />
        </div>
        <div className="auth-field">
          <label htmlFor="register-email">이메일</label>
          <div className="auth-row">
            <input type="email" name="email" id="register-email" aria-describedby={emailNotice ? 'register-email-status' : 'register-email-help'}
              autoComplete="email" className="ui-input" value={formData.email} onChange={handleChange} required />
            <button type="button" onClick={() => void sendCode()} disabled={sending} className="ui-btn">
              {sending ? '보내는 중…' : codeSent ? '다시 받기' : '인증 코드 받기'}
            </button>
          </div>
        </div>
        {/* One two-line slot under the email: the help, or the answer to 인증 코드 받기 in its place (2026-12-07). */}
        <div className="auth-slot">
          {emailNotice
            ? <p id="register-email-status" role="status" className={`auth-msg ${emailNotice.ok ? 'text-muted' : 'is-error'}`}>{emailNotice.text}</p>
            : <p id="register-email-help" className="auth-note">아이디를 찾거나 비밀번호를 재설정할 때 이 이메일로 보내 드려요.</p>}
        </div>
        {codeSent && <CodeInput label="인증 코드 6자리" value={formData.code} onChange={code => setFormData(current => ({ ...current, code }))} />}
        <label className="auth-field"><span>비밀번호</span><input type="password" name="password" autoComplete="new-password" className="ui-input"
          value={formData.password} onChange={handleChange} required /></label>
        <label className="auth-field"><span>비밀번호 확인</span><input type="password" name="confirmPassword" autoComplete="new-password" className="ui-input"
          value={formData.confirmPassword} onChange={handleChange} required /></label>
        <Button type="submit" variant="primary" fullWidth disabled={busy} className="mt-1">가입하기</Button>
      </form>
    </AuthFrame>
  );
};

export default Register;
