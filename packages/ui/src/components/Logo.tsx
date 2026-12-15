/**
 * The DeezNuts mark: a spade over two poker chips. One flat colour (the text colour of its
 * parent), so it works as a sidebar logo and, as a standalone file, as the favicon.
 */
export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg
      className="logo"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M32 2C24 10 15 14.5 15 21.5C15 25.8 18.4 29 22.6 29C25.6 29 28.2 27.6 29.6 25.4C29.4 29.2 28.2 31.4 25.5 33.5H38.5C35.8 31.4 34.6 29.2 34.4 25.4C35.8 27.6 38.4 29 41.4 29C45.6 29 49 25.8 49 21.5C49 14.5 40 10 32 2Z" />
      <path
        fillRule="evenodd"
        transform="translate(19 47)"
        d="M0 0m-15 0a15 15 0 1 0 30 0a15 15 0 1 0 -30 0ZM0 0m-11.5 0a11.5 11.5 0 1 0 23 0a11.5 11.5 0 1 0 -23 0ZM0 0m-10 0a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z"
      />
      <path
        fillRule="evenodd"
        transform="translate(45 47)"
        d="M0 0m-15 0a15 15 0 1 0 30 0a15 15 0 1 0 -30 0ZM0 0m-11.5 0a11.5 11.5 0 1 0 23 0a11.5 11.5 0 1 0 -23 0ZM0 0m-10 0a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z"
      />
    </svg>
  );
}
