import express from "express"
import cors from "cors"
import "dotenv/config"
import { MongoClient} from "mongodb"

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

const client = new MongoClient(process.env.MongoDB_URI);

export async function connectToMongoDB(){
    try{
        await client.connect();
        return client; 
        console.log("Connected to MongoDB");
    } catch (error) {
        console.error("Error connecting to MongoDB:", error);
    }
}

const connectedClient = await connectToMongoDB();
const db = connectedClient.db("StudioSpace");
const studios = db.collection("studios");

app.get("/", (req, res)=>{
    res.send("Hello World")
})

app.get("/studios", async (req, res)=>{
    const cursor = await studios.find({});
    const results = await cursor.toArray();
    res.json(results);
})

app.listen(PORT, ()=>{
    console.log(`Server is running on port ${PORT}`)
})