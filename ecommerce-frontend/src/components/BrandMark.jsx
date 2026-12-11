
/* Symbol-only logo: a shopping bag that smiles. */
function BrandMark({ size = 28 }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
            focusable="false"
        >
            <path
                d="M8.4 11.5h15.2l1.4 14.1a2.4 2.4 0 0 1-2.4 2.6H9.4A2.4 2.4 0 0 1 7 25.6z"
                fill="currentColor"
            />
            <path
                d="M11.8 11.5v-1.6a4.2 4.2 0 0 1 8.4 0v1.6"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
            />
            <path
                d="M12.2 18.2c.9 1.7 2.2 2.6 3.8 2.6s2.9-.9 3.8-2.6"
                stroke="#782C49"
                strokeWidth="2.2"
                strokeLinecap="round"
            />
        </svg>
    );
}

export default BrandMark;
