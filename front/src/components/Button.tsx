import type React from 'react';

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  /** default: bordered; primary: the main action and go: start/resume (both light green); stop: red text; danger: red fill. */
  variant?: 'default' | 'primary' | 'go' | 'stop' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg' | 'big';
  fullWidth?: boolean;
};

const SIZE = { sm: ' is-sm', md: '', lg: ' is-lg', big: ' is-big' };

/** The shared button (styles/ui.css `.ui-btn`). */
const Button = ({ children, variant = 'default', size = 'md', fullWidth = false, className = '', type = 'button', ...props }: ButtonProps) => (
  <button type={type} className={`ui-btn${variant === 'default' ? '' : ` is-${variant}`}${SIZE[size]}${fullWidth ? ' is-wide' : ''} ${className}`} {...props}>
    {children}
  </button>
);

export default Button;
