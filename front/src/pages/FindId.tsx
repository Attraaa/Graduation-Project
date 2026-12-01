import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import Button from '../components/Button';
import { findId } from '../utils/authStore';
import AuthFrame from '../features/auth/AuthFrame';

const FindId = () => {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setMessage((await findId(email)).message);
    setSending(false);
  };

  return (
    <AuthFrame title="아이디 찾기" icon={<Search size={20} />} sub="가입할 때 등록한 이메일로 아이디를 보내 드립니다."
      foot={<Link to="/login" className="ui-link">로그인으로 돌아가기</Link>}>
      <form onSubmit={handleSubmit} className="auth-form">
        <label className="auth-field"><span>이메일</span><input type="email" aria-describedby={message ? 'find-id-result' : undefined}
          autoComplete="email" className="ui-input" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        {message && <p id="find-id-result" role="status" className="auth-result">{message}</p>}
        <Button type="submit" variant="primary" fullWidth disabled={sending}>{sending ? '보내는 중…' : '아이디 찾기'}</Button>
        <p className="auth-note text-center">이메일을 등록하지 않은 계정은 관리자에게 문의해 주세요.</p>
      </form>
    </AuthFrame>
  );
};

export default FindId;
