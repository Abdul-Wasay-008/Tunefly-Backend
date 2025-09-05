const { Resend } = require('resend');
const resend = new Resend(process.env.RESEND_API_KEY);

async function SendGMail(email, otp) {
    try {
        const { data, error } = await resend.emails.send({
            from: 'TuneFly <noreply@tunefly.io>',
            to: email,
            subject: 'Your Activation Code is Here',
            html: `
        Hi, ${email},<br>
        <h2>Welcome To TuneFly</h2>
        <p><h1>${otp}</h1></p>
        <br>Please use this code to verify your account.<br>
        <br>Sincerely,<br>
        TuneFly
      `,
        });

        if (error) {
            console.error("❌ Resend error:", error);
            return false;
        }
        console.log("✅ Email sent:", data);
        return true;
    } catch (err) {
        console.error("❌ Mail send failed:", err);
        return false;
    }
}

module.exports = { SendGMail };
