const { PrismaClient } = require('@prisma/client');
const { generateToken, verifyToken, checkUserName, createUserProfile, generateRandomNumber } = require('../middleware/authmiddleware');
const uuidv4 = require('uuid').v4;
const { OTPGenerate, OTPUpdate } = require('../middleware/otpmiddleware');
const utils = require('../utils/createHashPassword');

const prisma = new PrismaClient()

module.exports = {
    //signup
    // signup: async function signup(data) {
    //     const uuid = uuidv4();
    //     try {
    //         const existingUserEmail = await prisma.user.findUnique({
    //             where: { email: data.email },
    //         });

    //         if (existingUserEmail) {
    //             throw ('Email already exists');
    //         }
    //         const existingUserName = await checkUserName(data)
    //         if (existingUserName) {
    //             throw ('Username  already exists');
    //         }

    //         const hashedPassword = utils.createHash(data.password)

    //         if (!hashedPassword) {
    //             throw ("Error creating new user password")
    //         }
    //         if (data?.usertype && data?.usertype?.toLowerCase() === "driver") {
    //             const availableQrCode = await prisma.qrcode.findMany({
    //                 where: {
    //                     userId: null,
    //                 },
    //             })
    //             if (availableQrCode.length) {
    //                 await prisma.qrcode.update({
    //                     where: { id: availableQrCode[0].id },
    //                     data: { userId: uuid },
    //                 });
    //             } else {
    //                 throw ("No available QR code IDs to assign. Please try again later.")
    //             }
    //         }

    //         const createUser = await prisma.user.create({
    //             data: {
    //                 uuid: uuid,
    //                 email: data.email,
    //                 password: hashedPassword,
    //                 usertype: data.usertype,
    //             },
    //             select: {
    //                 uuid: true, email: true
    //             }
    //         })


    //         const userProfileCreate = await createUserProfile(data, uuid)
    //         const otp = await OTPGenerate(data, uuid)
    //         if (createUser && userProfileCreate && otp) {
    //             return "Account create successfully && Otp send"
    //         }
    //     } catch (error) {
    //         throw error
    //     }


    // },
    signup: async function signup(data) {
        const uuid = uuidv4();
        try {
            // 1. Check if email already exists
            const existingUserEmail = await prisma.user.findUnique({
                where: { email: data.email },
            });
            if (existingUserEmail) {
                throw ("Email already exists");
            }

            // 2. Check if username already exists
            const existingUserName = await checkUserName(data);
            if (existingUserName) {
                throw ("Username already exists");
            }

            // 3. Hash password
            const hashedPassword = utils.createHash(data.password);
            if (!hashedPassword) {
                throw ("Error creating new user password");
            }

            // 4. (Removed QR code dependency for drivers)
            if (data?.usertype?.toLowerCase() === "driver") {
                console.log("Driver signup successful");
            }

            // 5. Create user in DB
            const createUser = await prisma.user.create({
                data: {
                    uuid: uuid,
                    email: data.email,
                    password: hashedPassword,
                    usertype: data.usertype,
                },
                select: {
                    uuid: true,
                    email: true,
                },
            });

            // 6. Create user profile
            const userProfileCreate = await createUserProfile(data, uuid);

            // 7. Generate OTP
            const otp = await OTPGenerate(data, uuid);

            // 8. Final success check
            if (createUser && userProfileCreate && otp) {
                return "Account created successfully && Otp sent";
            }
        } catch (error) {
            throw error;
        }
    },


    //verifyemail
    VerifyEmail: async function VerifyEmail(data, otp) {
        try {

            const existingUserEmail = await prisma.otp.findUnique({
                where: { email: data.email },
            });
            if (!existingUserEmail) {
                throw ('Email not found');
            }
            const OtpCheck = await prisma.otp.findFirst({
                where: {
                    AND: [
                        { email: data.email, otp: Number(otp) }
                    ]
                }
            })
            if (OtpCheck) {
                const updateStatusVerify = await prisma.user.update({
                    where: { email: data.email },
                    data: { verify_email: true, updated_At: new Date() },
                })
                const deteteOtp = await prisma.otp.delete({
                    where: {
                        email: data.email
                    }
                })
                if (deteteOtp && updateStatusVerify) {
                    if (data.value) {
                        return updateStatusVerify
                    }
                    return ("Verification Successfull")
                }

            } else {
                throw ("Otp invalid")
            }



        } catch (error) {
            throw error
        }


    },

    //login
    login: async function login(data) {
        try {
            const existingUserEmail = await prisma.user.findUnique({
                where: { email: data.email },
            });

            if (!existingUserEmail) {
                throw ('Email not found');
            }
            const hashedPassword = await utils.isValidPassword(data.password, existingUserEmail?.password)
            if (!hashedPassword) {
                throw ('password is not valid')
            }
            if (existingUserEmail.usertype != data.usertype) {
                throw (`${data.usertype} not found`)
            }
            if (existingUserEmail.verify_email == false) {
                OTPUpdate(data)
                throw ('Email is not verified')
            }




            const token = await generateToken(existingUserEmail)
            if (data.usertype == "artist") {
                const userdata = await prisma.user.findUnique({
                    where: {
                        uuid: existingUserEmail.uuid,
                    },
                    include: {
                        UserArtistProfile: true
                    }
                })

                return { "user": userdata, "token": token }
            } else if (data.usertype == "driver") {
                const userdata = await prisma.user.findUnique({
                    where: {
                        uuid: existingUserEmail.uuid,
                    },
                    include: {
                        UserDriverProfile: true
                    }
                })
                return { "user": userdata, "token": token }
            } else {
                return { "user": existingUserEmail, "token": token }
            }



        } catch (error) {
            throw error
        }


    },

    //forgetpassword
    forgetpassword: async function forgetpassword(data) {
        try {
            const existingUserEmail = await prisma.user.findUnique({
                where: { email: data.email },
            });
            if (!existingUserEmail) {
                throw ('Email not found');
            }
            if (existingUserEmail.usertype != data.usertype) {
                throw (`${data.usertype} not found`)
            }

            const check = await prisma.otp.findFirst({ where: { email: data.email } })

            if (check) {
                const otp = await OTPUpdate(data)
                if (otp) {
                    return "Otp send successfull"
                }
            } else {
                const otp = await OTPGenerate(data, existingUserEmail.uuid)
                if (otp) {
                    return "Otp send successfull"
                }
            }
        } catch (error) {
            throw error
        }


    },

    //setPassowrd
    setpassword: async function setpassword(data) {
        try {
            const existingUserEmail = await prisma.user.findUnique({
                where: { email: data.email, usertype: data.usertype },
            });

            if (!existingUserEmail) {
                throw ('User not found');
            }

            const hashedPassword = utils.createHash(data.password)

            if (!hashedPassword) {
                throw ("Error creating new user password")
            }
            const updateuserdata = await prisma.user.update({
                where: {
                    uuid: existingUserEmail.uuid
                },
                data: {
                    password: hashedPassword,
                    updated_At: new Date()
                }
            })
            if (updateuserdata) {
                return "set password successfull"
            }
        } catch (error) {
            throw error
        }
    },

    //otpsend
    otpSend: async function otpSend(data) {
        try {
            const existingUserEmail = await prisma.user.findUnique({
                where: { email: data.email.toLowerCase() },
            });
            if (!existingUserEmail) {
                throw ('Email not found');
            }
            const generateotp = await OTPUpdate(data)
            if (generateotp) {
                return "Otp send successfull"
            }
        } catch (error) {
            throw error
        }

    },

    //logout
    logout: async function logout(data) {
        try {
            const existingUserEmail = await prisma.user.findUnique({
                where: { email: data.email },
            });
            if (!existingUserEmail) {
                throw ('Email not found');
            }
            return "Logout successfully!"

        } catch (error) {
            throw error
        }
    },

    //deleteAccount
    deleteAccount: async function deleteAccount(data) {
        try {
            const user = await prisma.user.findUnique({
                where: { uuid: data.userId },
            });

            if (!user) {
                throw new Error("User not found");
            }

            await prisma.$transaction(async (tx) => {
                await tx.otp.deleteMany({ where: { email: user.email } });
                // --- artist side ---
                await tx.manageartistprofile.deleteMany({ where: { userId: data.userId } });
                await tx.userartistprofile.deleteMany({ where: { userId: data.userId } });

                // --- driver side ---
                await tx.driveruserlicense.deleteMany({ where: { userId: data.userId } });
                await tx.userdriverprofile.deleteMany({ where: { userId: data.userId } });

                // --- music side ---
                await tx.currentsong.deleteMany({ where: { userId: data.userId } });
                await tx.notification.deleteMany({ where: { fromId: data.userId } });
                await tx.notification.deleteMany({ where: { toId: data.userId } });
                await tx.artistlibrary.deleteMany({ where: { userId: data.userId } });
                await tx.artistlibraryApprovel.deleteMany({ where: { userId: data.userId } });

                // --- financials ---
                await tx.availablebalance.deleteMany({ where: { userId: data.userId } });
                await tx.earning.deleteMany({ where: { userId: data.userId } });
                await tx.adminearning.deleteMany({ where: { userId: data.userId } });
                await tx.savecard.deleteMany({ where: { userId: data.userId } });
                await tx.withdraw.deleteMany({ where: { userId: data.userId } });

                // --- tracks & activity ---
                await tx.likedtrack.deleteMany({ where: { userId: data.userId } });
                await tx.historytrack.deleteMany({ where: { userId: data.userId } });
                await tx.impressions.deleteMany({ where: { userId: data.userId } });
                await tx.listener.deleteMany({ where: { userId: data.userId } });
                await tx.songplayed.deleteMany({ where: { userId: data.userId } });

                // --- qrcodes ---
                await tx.qrcode.deleteMany({ where: { userId: data.userId } });

                // --- finally delete the user ---
                await tx.user.delete({
                    where: { uuid: data.userId },
                });
            });

            return "Account deleted successfully!";
        } catch (error) {
            console.error("Delete error:", error);
            throw error;
        }
    }
}